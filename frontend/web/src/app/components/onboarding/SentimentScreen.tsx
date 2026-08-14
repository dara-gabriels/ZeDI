import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useOnboarding } from '../../context/OnboardingContext';
import { ProgressBar } from './ProgressBar';

export function SentimentScreen() {
  const navigate = useNavigate();
  const { data, updateData, setProgress } = useOnboarding();
  const [selected, setSelected] = useState(data.spendingHabit);

  useEffect(() => {
    setProgress(37.5);
  }, [setProgress]);

  const options = [
    { value: 'strict', label: 'Strict & Disciplined', emoji: '💪' },
    { value: 'scattered', label: 'A bit scattered', emoji: '🤷' },
    { value: 'stressed', label: 'Stressed', emoji: '😰' },
    { value: 'stable', label: 'Stable', emoji: '✅' },
  ];

  const handleSelect = (value: string) => {
    setSelected(value);
    updateData('spendingHabit', value);
  };

  const handleContinue = () => {
    if (selected) {
      navigate('/onboarding/employment');
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] text-white flex flex-col">
      <ProgressBar progress={37.5} />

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
          className="flex-1"
        >
          <h1 className="text-2xl font-bold mb-3">
            How would you describe your spending habits lately?
          </h1>
          <p className="text-gray-400 mb-8">
            This helps us tailor ZeDI's AI insights for you.
          </p>

          <div className="space-y-3">
            {options.map((option, index) => (
              <motion.button
                key={option.value}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                onClick={() => handleSelect(option.value)}
                className={`w-full p-5 rounded-xl border-2 transition-all text-left flex items-center justify-between ${
                  selected === option.value
                    ? 'bg-[#4783EF]/20 border-[#4783EF]'
                    : 'bg-[#1A1F2E] border-gray-700 hover:border-gray-600'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{option.emoji}</span>
                  <span className="text-lg">{option.label}</span>
                </div>
                {selected === option.value && (
                  <CheckCircle2 className="w-6 h-6 text-[#4783EF]" />
                )}
              </motion.button>
            ))}
          </div>
        </motion.div>

        {/* CTA */}
        <button
          onClick={handleContinue}
          disabled={!selected}
          className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#4783EF]/20 mt-auto"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
