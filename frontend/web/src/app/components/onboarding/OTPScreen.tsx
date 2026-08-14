import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { motion } from "motion/react";
import { ArrowLeft, ShieldCheck, Mail } from "lucide-react";
import { useOnboarding } from "../../context/OnboardingContext";
import { ProgressBar } from "./ProgressBar";
import { toast } from "sonner";
import {
  apiVerifyPhoneOtp,
  apiSendPhoneOtp,
  apiSendEmailOtp,
  apiVerifyEmailOtp,
  ApiError,
} from "../../../lib/api";

type Step = "phone" | "email";

export function OTPScreen() {
  const navigate = useNavigate();
  const { data, setProgress, updateData } = useOnboarding();
  const [step, setStep] = useState<Step>("phone");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [resendTimer, setResendTimer] = useState(59);
  const [isVerifying, setIsVerifying] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    setProgress(step === "phone" ? 90 : 95);
    console.log(
      `Sending ${step} OTP for:`,
      step === "phone" ? data.phoneNumber : data.email,
    );
    // Send appropriate OTP when component mounts or step changes
    const sendOtp = async () => {
      try {
        if (step === "phone") {
          await apiSendPhoneOtp(data.phoneNumber);
          console.log("Phone OTP sent successfully");
        } else {
          await apiSendEmailOtp(data.phoneNumber, data.email);
          console.log("Email OTP sent successfully");
        }
      } catch (err) {
        console.error(`Failed to send ${step} OTP:`, err);
      }
    };
    sendOtp();
  }, [setProgress, step, data.phoneNumber, data.email]);

  useEffect(() => {
    if (resendTimer > 0) {
      const timer = setTimeout(() => setResendTimer(resendTimer - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendTimer]);

  // Reset OTP inputs when step changes
  useEffect(() => {
    setOtp(["", "", "", "", "", ""]);
    setTimeout(() => inputRefs.current[0]?.focus(), 100);
  }, [step]);

  const handleChange = (index: number, value: string) => {
    if (value.length > 1) value = value.slice(-1);
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);
    if (value && index < 5) inputRefs.current[index + 1]?.focus();
    if (newOtp.every((d) => d !== "") && index === 5)
      handleVerify(newOtp.join(""));
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async (code: string) => {
    if (isVerifying) return;
    setIsVerifying(true);

    console.log(`Verifying ${step} OTP:`, code);

    try {
      if (step === "phone") {
        await apiVerifyPhoneOtp(data.phoneNumber, code);
        console.log("Phone verified successfully");
        toast.success("Phone verified!");
        setStep("email");
        setResendTimer(59);
      } else {
        await apiVerifyEmailOtp(data.phoneNumber, data.email, code);
        console.log("Email verified successfully");
        toast.success("Email verified!");
        navigate("/onboarding/create-pin");
      }
    } catch (err) {
      console.error(`Failed to verify ${step} OTP:`, err);
      const msg =
        err instanceof ApiError
          ? err.message
          : "Invalid code. Please try again.";
      toast.error(msg);
      setOtp(["", "", "", "", "", ""]);
      inputRefs.current[0]?.focus();
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0) return;
    try {
      if (step === "phone") {
        await apiSendPhoneOtp(data.phoneNumber);
      } else {
        await apiSendEmailOtp(data.phoneNumber, data.email);
      }
      setResendTimer(59);
      toast.success("Code resent!");
    } catch {
      toast.error("Failed to resend. Please try again.");
    }
  };

  const isComplete = otp.every((d) => d !== "");
  const isPhone = step === "phone";

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white flex flex-col relative"
      style={{
        backgroundImage:
          "url(https://images.unsplash.com/photo-1689005046800-38a1f4f47a51?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#0A0E1A]/75 via-[#1A1F2E]/70 to-[#4783EF]/25" />
      <div className="relative z-10 min-h-screen flex flex-col">
        <ProgressBar progress={95} />

        <div className="max-w-lg mx-auto px-6 py-6 flex flex-col flex-1">
          <div className="flex items-center gap-4 mb-8">
            <button
              onClick={() => navigate(-1)}
              className="p-2 hover:bg-white/5 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-xl font-semibold">
              {isPhone ? "Phone Verification" : "Email Verification"}
            </h2>
          </div>

          <motion.div
            key={step}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3 }}
            className="flex-1 flex flex-col"
          >
            <div className="mb-8 text-center">
              <div className="inline-flex p-4 bg-[#4783EF]/20 border border-[#4783EF]/30 rounded-full mb-6">
                {isPhone ? (
                  <ShieldCheck className="w-12 h-12 text-[#4783EF]" />
                ) : (
                  <Mail className="w-12 h-12 text-[#4783EF]" />
                )}
              </div>
              <h1 className="text-2xl font-bold mb-3">
                {isPhone ? "Check your messages" : "Check your email"}
              </h1>
              <p className="text-gray-400 break-all">
                We sent a 6-digit code to{" "}
                <span className="text-white font-mono block mt-1">
                  {isPhone ? (data.phoneNumber || "your phone") : data.email}
                </span>
              </p>
              {process.env.NODE_ENV === "development" && (
                <p className="text-xs text-yellow-400 mt-2">
                  💡 Dev mode: Check backend console or use code: 123456
                </p>
              )}
              {!isPhone && (
                <p className="text-xs text-gray-500 mt-2">
                  Level 1 verification — almost there!
                </p>
              )}
            </div>

            <div className="flex justify-center gap-2 sm:gap-3 mb-8 px-2 sm:px-0">
              {otp.map((digit, index) => (
                <input
                  key={`${step}-${index}`}
                  ref={(el) => (inputRefs.current[index] = el)}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) =>
                    handleChange(index, e.target.value.replace(/\D/g, ""))
                  }
                  onKeyDown={(e) => handleKeyDown(index, e)}
                  autoFocus={index === 0}
                  className="w-12 sm:w-14 h-14 sm:h-16 bg-[#1A1F2E] border-2 border-gray-700 rounded-xl text-center text-xl sm:text-2xl font-mono focus:outline-none focus:ring-2 focus:ring-[#4783EF] focus:border-[#4783EF] transition-all flex-shrink-0"
                />
              ))}
            </div>

            <div className="text-center">
              {resendTimer > 0 ? (
                <p className="text-gray-400">
                  Resend code in{" "}
                  <span className="text-[#4783EF] font-mono">
                    {resendTimer}s
                  </span>
                </p>
              ) : (
                <button
                  onClick={handleResend}
                  className="text-[#4783EF] hover:underline font-medium"
                >
                  Resend code
                </button>
              )}
            </div>
          </motion.div>

          <button
            onClick={() => handleVerify(otp.join(""))}
            disabled={!isComplete || isVerifying}
            className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#4783EF]/20 mt-auto"
          >
            {isVerifying ? "Verifying…" : "Verify & Continue"}
          </button>
        </div>
      </div>
    </div>
  );
}
