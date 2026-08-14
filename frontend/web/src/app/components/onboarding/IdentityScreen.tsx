import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { useOnboarding } from '../../context/OnboardingContext';
import { ProgressBar } from './ProgressBar';

export function IdentityScreen() {
  const navigate = useNavigate();
  const { data, updateData, setProgress } = useOnboarding();
  const [fullName, setFullName] = useState(data.fullName);

  useEffect(() => {
    setProgress(35);
  }, [setProgress]);

  const handleContinue = () => {
    if (!fullName.trim()) {
      return;
    }
    updateData('fullName', fullName);
    navigate('/onboarding/address');
  };

  const isValid = fullName.trim().length > 0;

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white flex flex-col relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1636990649778-fd699d27c875?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-[#0A0E1A]/75 via-[#1A1F2E]/70 to-[#8523EC]/25"></div>
      <div className="relative z-10 min-h-screen flex flex-col">
      <ProgressBar progress={12.5} />

      <div className="max-w-lg mx-auto px-6 py-6 flex flex-col flex-1">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={() => navigate(-1)}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-xl font-semibold">What's your full name?</h2>
        </div>

        {/* Form */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="space-y-6 flex-1"
        >
          <div>
            <label className="block text-sm text-gray-400 mb-2">Full Name (as it appears on your ID)</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter your full name"
              autoFocus
              className="w-full px-4 py-4 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#4783EF] text-white placeholder-gray-500"
            />
            <p className="text-xs text-gray-500 mt-2">
              This will be used as your account name
            </p>
          </div>

          <div className="bg-[#1A1F2E] border border-gray-700/50 rounded-xl p-4">
            <p className="text-sm text-gray-400">
              Make sure this matches your government-issued ID for verification purposes.
            </p>
          </div>
        </motion.div>

        {/* CTA */}
        <button
          onClick={handleContinue}
          disabled={!isValid}
          className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#4783EF]/20 mt-auto"
        >
          Continue
        </button>
      </div>
      </div>
    </div>
  );
}
