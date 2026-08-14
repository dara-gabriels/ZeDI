import { useState } from "react";
import { useNavigate } from "react-router";
import { motion } from "motion/react";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { useOnboarding } from "../../context/OnboardingContext";
import { toast } from "sonner";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function generateUsername(first: string, last: string): string {
  return `${first}${last}`.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "user";
}

function normalisePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.startsWith("0") ? `+234${digits.slice(1)}` : `+234${digits}`;
}

export function SignUpBasicScreen() {
  const navigate = useNavigate();
  const { updateData } = useOnboarding();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreed, setAgreed] = useState(false);

  const handleContinue = () => {
    const fn = firstName.trim();
    const ln = lastName.trim();

    if (!fn || !ln || !email || !phone || !password || !confirmPassword) {
      toast.error("Please fill in all fields");
      return;
    }
    if (!EMAIL_RE.test(email)) {
      toast.error("Please enter a valid email address");
      return;
    }
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 11) {
      toast.error("Enter a valid Nigerian phone number (e.g. 08012345678)");
      return;
    }
    if (password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    if (!agreed) {
      toast.error("Please agree to the Terms & Privacy Policy");
      return;
    }

    updateData("firstName", fn);
    updateData("lastName", ln);
    updateData("email", email.toLowerCase().trim());
    updateData("phoneNumber", normalisePhone(phone));
    updateData("password", password);
    updateData("username", generateUsername(fn, ln));
    navigate("/onboarding/otp");
  };

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white relative"
      style={{
        backgroundImage:
          "url(https://images.unsplash.com/photo-1615714880989-1b48c82d8f45?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#0A0E1A]/80 via-[#1A1F2E]/75 to-[#8523EC]/25 pointer-events-none" />
      <div className="relative z-10 min-h-screen overflow-y-auto">
        <div className="max-w-lg mx-auto px-6 py-8">
          <div className="flex items-center mb-6">
            <button
              onClick={() => navigate("/onboarding/welcome")}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="mb-6">
              <h1 className="text-3xl font-bold mb-1">Create your account</h1>
              <p className="text-gray-400 text-sm">Just a few details to get started</p>
            </div>

            <div className="space-y-4">
              {/* Name row */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">First name</label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Ada"
                    autoFocus
                    className="w-full bg-[#1A1F2E] border border-gray-700 rounded-xl py-3 px-4 text-white placeholder:text-gray-500 focus:outline-none focus:border-[#4783EF] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Last name</label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Okonkwo"
                    className="w-full bg-[#1A1F2E] border border-gray-700 rounded-xl py-3 px-4 text-white placeholder:text-gray-500 focus:outline-none focus:border-[#4783EF] transition-colors"
                  />
                </div>
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs text-gray-400 mb-1">Email address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ada@example.com"
                  autoComplete="email"
                  className="w-full bg-[#1A1F2E] border border-gray-700 rounded-xl py-3 px-4 text-white placeholder:text-gray-500 focus:outline-none focus:border-[#4783EF] transition-colors"
                />
              </div>

              {/* Phone */}
              <div>
                <label className="block text-xs text-gray-400 mb-1">Phone number</label>
                <div className="flex gap-2">
                  <div className="px-3 py-3 bg-[#1A1F2E] border border-gray-700 rounded-xl text-gray-400 text-sm whitespace-nowrap">
                    🇳🇬 +234
                  </div>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 11))}
                    placeholder="08012345678"
                    autoComplete="tel"
                    className="flex-1 bg-[#1A1F2E] border border-gray-700 rounded-xl py-3 px-4 text-white placeholder:text-gray-500 focus:outline-none focus:border-[#4783EF] transition-colors font-mono"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs text-gray-400 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    className="w-full bg-[#1A1F2E] border border-gray-700 rounded-xl py-3 pl-4 pr-12 text-white placeholder:text-gray-500 focus:outline-none focus:border-[#4783EF] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm password */}
              <div>
                <label className="block text-xs text-gray-400 mb-1">Confirm password</label>
                <div className="relative">
                  <input
                    type={showConfirm ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    className="w-full bg-[#1A1F2E] border border-gray-700 rounded-xl py-3 pl-4 pr-12 text-white placeholder:text-gray-500 focus:outline-none focus:border-[#4783EF] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Terms */}
              <div className="flex items-start gap-3 pt-1">
                <input
                  type="checkbox"
                  id="agree"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#4783EF] cursor-pointer"
                />
                <label htmlFor="agree" className="text-xs text-gray-400 cursor-pointer">
                  I agree to the{" "}
                  <span className="text-[#4783EF]">Terms of Service</span> and{" "}
                  <span className="text-[#4783EF]">Privacy Policy</span>
                </label>
              </div>

              <button
                onClick={handleContinue}
                className="w-full py-4 bg-[#4783EF] text-white rounded-xl font-semibold hover:bg-[#4783EF]/90 transition-colors shadow-lg shadow-[#4783EF]/20 mt-2"
              >
                Continue
              </button>

              <p className="text-center text-xs text-gray-500">
                Already have an account?{" "}
                <button
                  onClick={() => navigate("/login")}
                  className="text-[#4783EF] hover:underline"
                >
                  Sign in
                </button>
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
