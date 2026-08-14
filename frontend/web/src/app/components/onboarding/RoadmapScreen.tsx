import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useOnboarding } from '../../context/OnboardingContext';
import { ProgressBar } from './ProgressBar';

export function RoadmapScreen() {
  const navigate = useNavigate();
  const { data, setProgress } = useOnboarding();

  useEffect(() => {
    setProgress(25);
  }, [setProgress]);

  const steps = [
    'A few questions about your goals',
    'Identity verification (KYC)',
    'Set up your wallet',
  ];

  return (
    <div className="min-h-screen bg-[#0A0E1A] text-white flex flex-col">
      <ProgressBar progress={25} />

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
          className="flex-1 flex flex-col"
        >
          <h1 className="text-3xl font-bold mb-4">
            Hi {data.fullName.split(' ')[0]}, let's customize ZeDI for you.
          </h1>

          <p className="text-gray-400 mb-8">Here's what's next:</p>

          <div className="space-y-4 mb-12">
            {steps.map((step, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="flex items-start gap-4 p-4 bg-[#1A1F2E] border border-gray-700/50 rounded-xl"
              >
                <div className="flex-shrink-0 w-8 h-8 bg-[#4783EF]/20 border border-[#4783EF]/50 rounded-full flex items-center justify-center text-sm font-semibold text-[#4783EF]">
                  {index + 1}
                </div>
                <p className="text-gray-200 pt-1">{step}</p>
              </motion.div>
            ))}
          </div>

          <div className="bg-gradient-to-r from-[#4783EF]/10 to-[#8523EC]/10 border border-[#4783EF]/30 rounded-xl p-4">
            <p className="text-sm text-gray-300">
              This should take less than 3 minutes. Your data is encrypted and secure.
            </p>
          </div>
        </motion.div>

        {/* CTA */}
        <button
          onClick={() => navigate('/onboarding/sentiment')}
          className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors shadow-lg shadow-[#4783EF]/20 mt-auto"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
