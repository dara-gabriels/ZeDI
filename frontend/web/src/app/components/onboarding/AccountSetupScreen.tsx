import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, Shield } from 'lucide-react';
import { useOnboarding } from '../../context/OnboardingContext';
import { ProgressBar } from './ProgressBar';

export function AccountSetupScreen() {
  const navigate = useNavigate();
  const { setProgress } = useOnboarding();

  useEffect(() => {
    setProgress(75);
  }, [setProgress]);

  return (
    <div className="min-h-screen bg-[#0A0E1A] text-white flex flex-col">
      <ProgressBar progress={75} />

      <div className="max-w-lg mx-auto px-6 py-6 flex flex-col flex-1">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={() => navigate(-1)}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex-1 flex flex-col items-center justify-center text-center"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="mb-8 p-6 bg-gradient-to-br from-[#4783EF]/20 to-[#8523EC]/20 border border-[#4783EF]/30 rounded-full"
          >
            <Shield className="w-16 h-16 text-[#4783EF]" />
          </motion.div>

          <h1 className="text-3xl font-bold mb-4">One last step to secure your wallet</h1>

          <p className="text-gray-400 text-lg mb-8">
            We'll verify your phone number to keep your account safe and give you access to all ZeDI features.
          </p>

          <div className="bg-[#1A1F2E] border border-gray-700/50 rounded-xl p-6 max-w-md">
            <ul className="space-y-3 text-left text-gray-300">
              <li className="flex items-start gap-3">
                <div className="w-1.5 h-1.5 rounded-full bg-[#4783EF] mt-2" />
                <span>Secure OTP verification</span>
              </li>
              <li className="flex items-start gap-3">
                <div className="w-1.5 h-1.5 rounded-full bg-[#4783EF] mt-2" />
                <span>Two-factor authentication ready</span>
              </li>
              <li className="flex items-start gap-3">
                <div className="w-1.5 h-1.5 rounded-full bg-[#4783EF] mt-2" />
                <span>Your data is encrypted end-to-end</span>
              </li>
            </ul>
          </div>
        </motion.div>

        {/* CTA */}
        <button
          onClick={() => navigate('/onboarding/phone')}
          className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors shadow-lg shadow-[#4783EF]/20 mt-auto"
        >
          Verify Phone Number
        </button>
      </div>
    </div>
  );
}
