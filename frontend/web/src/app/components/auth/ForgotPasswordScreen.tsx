import { useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, Mail, CheckCircle, Phone } from 'lucide-react';
import { toast } from 'sonner';

export function ForgotPasswordScreen() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'method' | 'email' | 'phone' | 'success'>('method');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [isLoading, setIsLoading] = useState(false);

  const handleSendEmailReset = async () => {
    if (!email || !email.includes('@')) {
      toast.error('Please enter a valid email address');
      return;
    }

    setIsLoading(true);
    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 1500));
    setIsLoading(false);
    setStep('success');
    toast.success('Password reset link sent to your email!');
  };

  const handleSendPhoneOTP = async () => {
    if (!phone || phone.length < 10) {
      toast.error('Please enter a valid phone number');
      return;
    }

    setIsLoading(true);
    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 1500));
    setIsLoading(false);
    toast.success('OTP sent to your phone!');
  };

  const handleOTPChange = (index: number, value: string) => {
    if (value.length > 1) return;
    if (!/^\d*$/.test(value)) return;

    const newOTP = [...otp];
    newOTP[index] = value;
    setOtp(newOTP);

    // Auto-focus next input
    if (value && index < 5) {
      const nextInput = document.getElementById(`otp-${index + 1}`);
      nextInput?.focus();
    }

    // Auto-verify when all filled
    if (newOTP.every((digit) => digit !== '') && index === 5) {
      handleVerifyOTP(newOTP.join(''));
    }
  };

  const handleVerifyOTP = async (otpCode: string) => {
    setIsLoading(true);
    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 1500));
    setIsLoading(false);

    if (otpCode === '123456') {
      setStep('success');
      toast.success('Phone verified! You can now reset your password.');
    } else {
      toast.error('Invalid OTP. Please try again.');
      setOtp(['', '', '', '', '', '']);
    }
  };

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1615714880989-1b48c82d8f45?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#0A0E1A]/75 via-[#1A1F2E]/70 to-[#8523EC]/25" />
      <div className="relative z-10 min-h-screen">
        <div className="max-w-lg mx-auto px-6 py-8">
          {/* Header */}
          <div className="flex items-center mb-8">
            <button
              onClick={() => step === 'method' ? navigate('/login') : setStep('method')}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-xl font-semibold ml-4">Forgot Password</h2>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            {/* Method Selection */}
            {step === 'method' && (
              <div className="space-y-6">
                <div className="text-center mb-8">
                  <h1 className="text-2xl font-bold mb-3">Reset Your Password</h1>
                  <p className="text-gray-400">
                    Choose how you'd like to reset your password
                  </p>
                </div>

                <button
                  onClick={() => setStep('email')}
                  className="w-full p-5 bg-[#1A1F2E] border-2 border-gray-700 rounded-xl hover:border-[#4783EF] transition-all text-left"
                >
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-[#4783EF]/20 rounded-xl">
                      <Mail className="w-6 h-6 text-[#4783EF]" />
                    </div>
                    <div>
                      <h3 className="font-semibold mb-1">Email Reset Link</h3>
                      <p className="text-sm text-gray-400">
                        We'll send a password reset link to your email
                      </p>
                    </div>
                  </div>
                </button>

                <button
                  onClick={() => setStep('phone')}
                  className="w-full p-5 bg-[#1A1F2E] border-2 border-gray-700 rounded-xl hover:border-[#4783EF] transition-all text-left"
                >
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-[#8523EC]/20 rounded-xl">
                      <Phone className="w-6 h-6 text-[#8523EC]" />
                    </div>
                    <div>
                      <h3 className="font-semibold mb-1">Phone Verification</h3>
                      <p className="text-sm text-gray-400">
                        Verify your identity via phone number
                      </p>
                    </div>
                  </div>
                </button>
              </div>
            )}

            {/* Email Reset */}
            {step === 'email' && (
              <div className="space-y-6">
                <div className="text-center mb-8">
                  <div className="w-16 h-16 bg-[#4783EF]/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <Mail className="w-8 h-8 text-[#4783EF]" />
                  </div>
                  <h1 className="text-2xl font-bold mb-3">Reset via Email</h1>
                  <p className="text-gray-400">
                    Enter your email address and we'll send you a reset link
                  </p>
                </div>

                <div>
                  <label className="block text-sm text-gray-400 mb-2">Email Address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-4 py-4 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#4783EF] text-white placeholder-gray-500"
                    autoFocus
                  />
                </div>

                <button
                  onClick={handleSendEmailReset}
                  disabled={isLoading}
                  className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#4783EF]/20"
                >
                  {isLoading ? 'Sending...' : 'Send Reset Link'}
                </button>
              </div>
            )}

            {/* Phone OTP */}
            {step === 'phone' && (
              <div className="space-y-6">
                <div className="text-center mb-8">
                  <div className="w-16 h-16 bg-[#8523EC]/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <Phone className="w-8 h-8 text-[#8523EC]" />
                  </div>
                  <h1 className="text-2xl font-bold mb-3">Verify Your Phone</h1>
                  <p className="text-gray-400">
                    Enter the 6-digit code sent to your phone
                  </p>
                </div>

                <div>
                  <label className="block text-sm text-gray-400 mb-2">Phone Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+234 800 000 0000"
                    className="w-full px-4 py-4 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8523EC] text-white placeholder-gray-500 mb-4"
                  />
                  <button
                    onClick={handleSendPhoneOTP}
                    disabled={isLoading}
                    className="w-full py-3 bg-[#8523EC]/20 text-[#8523EC] border border-[#8523EC]/30 rounded-xl font-medium hover:bg-[#8523EC]/30 transition-colors"
                  >
                    {isLoading ? 'Sending...' : 'Send OTP'}
                  </button>
                </div>

                <div>
                  <label className="block text-sm text-gray-400 mb-2">Enter OTP</label>
                  <div className="flex gap-2 justify-between">
                    {otp.map((digit, index) => (
                      <input
                        key={index}
                        id={`otp-${index}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOTPChange(index, e.target.value)}
                        className="w-12 h-14 bg-[#1A1F2E] border border-gray-700 rounded-xl text-center text-xl font-semibold focus:outline-none focus:ring-2 focus:ring-[#8523EC] text-white"
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Success */}
            {step === 'success' && (
              <div className="text-center space-y-6">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', duration: 0.6 }}
                  className="w-24 h-24 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4"
                >
                  <CheckCircle className="w-12 h-12 text-green-500" />
                </motion.div>

                <h1 className="text-2xl font-bold">Check Your Email</h1>
                <p className="text-gray-400">
                  We've sent a password reset link to your email address. Please check your inbox
                  and follow the instructions.
                </p>

                <button
                  onClick={() => navigate('/login')}
                  className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors shadow-lg shadow-[#4783EF]/20 mt-8"
                >
                  Back to Login
                </button>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
