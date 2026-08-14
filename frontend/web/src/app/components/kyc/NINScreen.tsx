import { useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, CreditCard, ShieldCheck } from 'lucide-react';
import { useOnboarding } from '../../context/OnboardingContext';
import { ProgressBar } from '../onboarding/ProgressBar';
import { toast } from 'sonner';

export function NINScreen() {
  const navigate = useNavigate();
  const { updateData } = useOnboarding();
  const [nin, setNin] = useState('');
  const [isVerifying] = useState(false);

  const handleContinue = () => {
    if (nin.length !== 11) {
      toast.error('NIN must be 11 digits');
      return;
    }
    // Store NIN in onboarding context; actual API verification happens in
    // OnboardingSuccessScreen after signup, when the user has an access token.
    updateData('nin', nin);
    navigate('/onboarding/generate-id');
  };

  const isValid = nin.length === 11;

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white flex flex-col relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1635776063328-153b13e3c245?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#0A0E1A]/75 via-[#1A1F2E]/70 to-[#4783EF]/30"></div>
      <div className="relative z-10 min-h-screen flex flex-col">
        <ProgressBar progress={25} />

        <div className="max-w-lg mx-auto px-6 py-6 flex flex-col flex-1">
          <div className="flex items-center gap-4 mb-8">
            <button onClick={() => navigate(-1)} className="p-2 hover:bg-white/5 rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-xl font-semibold">Identity Verification</h2>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="flex-1"
          >
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-3 bg-[#4783EF]/20 border border-[#4783EF]/30 rounded-xl">
                  <CreditCard className="w-8 h-8 text-[#4783EF]" />
                </div>
                <div className="px-3 py-1 bg-green-500/20 border border-green-500/30 rounded-full">
                  <span className="text-xs text-green-400 font-medium">Level 1 KYC</span>
                </div>
              </div>
              <h1 className="text-2xl font-bold mb-3">Enter your NIN</h1>
              <p className="text-gray-400">
                Your National Identity Number helps us verify your identity securely.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">
                  National Identity Number (NIN)
                </label>
                <input
                  type="text"
                  value={nin}
                  onChange={(e) => setNin(e.target.value.replace(/\D/g, '').slice(0, 11))}
                  placeholder="12345678901"
                  maxLength={11}
                  autoFocus
                  className="w-full px-4 py-4 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#4783EF] text-white placeholder-gray-500 font-mono text-lg tracking-wider"
                />
                <p className="text-xs text-gray-500 mt-2">Enter your 11-digit National Identity Number</p>
              </div>

              <div className="bg-[#1A1F2E] border border-gray-700/50 rounded-xl p-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-[#4783EF] mt-0.5 flex-shrink-0" />
                  <div>
                    <h4 className="font-medium mb-1 text-sm">Your data is secure</h4>
                    <p className="text-xs text-gray-400">
                      We use bank-level encryption to protect your personal information. Your NIN
                      will only be used for identity verification.
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-gradient-to-br from-[#4783EF]/10 to-[#8523EC]/10 border border-[#4783EF]/20 rounded-xl p-4">
                <h4 className="font-medium mb-3 text-sm">Unlock with Level 1 KYC:</h4>
                <ul className="space-y-2 text-sm text-gray-300">
                  <li className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#4783EF]" />
                    <span>Create your ZeDI wallet</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#4783EF]" />
                    <span>Make transactions up to ₦50,000</span>
                  </li>
                </ul>
              </div>
            </div>
          </motion.div>

          <button
            onClick={handleContinue}
            disabled={!isValid || isVerifying}
            className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#4783EF]/20 mt-auto"
          >
            {isVerifying ? 'Verifying…' : 'Verify & Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
