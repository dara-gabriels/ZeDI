import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, Wallet, Users, Bot, Receipt } from 'lucide-react';
import { useOnboarding } from '../../context/OnboardingContext';
import { ProgressBar } from './ProgressBar';

export function FeaturesScreen() {
  const navigate = useNavigate();
  const { updateData, data, setProgress } = useOnboarding();
  const [selected, setSelected] = useState<string[]>(data.features);

  useEffect(() => {
    setProgress(62.5);
  }, [setProgress]);

  const options = [
    { value: 'allocate', label: 'Allocate money to expenses', icon: Wallet },
    { value: 'tree', label: 'Build my Tree Network', icon: Users },
    { value: 'agent', label: 'Chat with AI Agent', icon: Bot },
    { value: 'bills', label: 'Automate bill payments', icon: Receipt },
  ];

  const handleToggle = (value: string) => {
    const newSelected = selected.includes(value)
      ? selected.filter((v) => v !== value)
      : [...selected, value];
    setSelected(newSelected);
    updateData('features', newSelected);
  };

  const handleContinue = () => {
    if (selected.length > 0) {
      navigate('/onboarding/kyc-complete?level=2');
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] text-white flex flex-col">
      <ProgressBar progress={62.5} />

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
          <h1 className="text-2xl font-bold mb-3">What brings you to ZeDI today?</h1>
          <p className="text-gray-400 mb-2">Select all that apply</p>
          <p className="text-sm text-[#4783EF] mb-8">
            {selected.length > 0 ? `${selected.length} selected` : 'Choose at least one'}
          </p>

          <div className="space-y-3">
            {options.map((option, index) => {
              const Icon = option.icon;
              const isSelected = selected.includes(option.value);

              return (
                <motion.button
                  key={option.value}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                  onClick={() => handleToggle(option.value)}
                  className={`w-full p-5 rounded-xl border-2 transition-all text-left flex items-center justify-between ${
                    isSelected
                      ? 'bg-[#4783EF]/20 border-[#4783EF]'
                      : 'bg-[#1A1F2E] border-gray-700 hover:border-gray-600'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-lg ${
                        isSelected ? 'bg-[#4783EF]/30' : 'bg-gray-700/50'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-lg">{option.label}</span>
                  </div>
                  {isSelected && <CheckCircle2 className="w-6 h-6 text-[#4783EF]" />}
                </motion.button>
              );
            })}
          </div>
        </motion.div>

        {/* CTA */}
        <button
          onClick={handleContinue}
          disabled={selected.length === 0}
          className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#4783EF]/20 mt-auto"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
