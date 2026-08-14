import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, Briefcase, User, Code, GraduationCap, Search } from 'lucide-react';
import { useOnboarding } from '../../context/OnboardingContext';
import { ProgressBar } from './ProgressBar';

export function EmploymentScreen() {
  const navigate = useNavigate();
  const { updateData, data, setProgress } = useOnboarding();
  const [selected, setSelected] = useState(data.employment);

  useEffect(() => {
    setProgress(50);
  }, [setProgress]);

  const options = [
    { value: 'fulltime', label: 'Full-time (Remote/Hybrid)', icon: Briefcase },
    { value: 'selfemployed', label: 'Self-employed/Founder', icon: User },
    { value: 'freelancer', label: 'Freelancer', icon: Code },
    { value: 'student', label: 'Student', icon: GraduationCap },
    { value: 'between', label: 'Between Jobs', icon: Search },
  ];

  const handleSelect = (value: string) => {
    setSelected(value);
    updateData('employment', value);
  };

  const handleContinue = () => {
    if (selected) {
      sessionStorage.setItem('kyc_l2_employment', selected);
      navigate('/onboarding/next-of-kin');
    }
  };

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white flex flex-col relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1614850523425-eec693b15af5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#0A0E1A]/75 via-[#1A1F2E]/70 to-[#10B981]/25" />
      <div className="relative z-10 min-h-screen flex flex-col">
      <ProgressBar progress={50} />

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
          <h1 className="text-2xl font-bold mb-3">What's your employment status?</h1>
          <p className="text-gray-400 mb-8">
            This helps us customize budget recommendations.
          </p>

          <div className="space-y-3">
            {options.map((option, index) => {
              const Icon = option.icon;
              return (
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
                    <div
                      className={`p-2 rounded-lg ${
                        selected === option.value ? 'bg-[#4783EF]/30' : 'bg-gray-700/50'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-lg">{option.label}</span>
                  </div>
                  {selected === option.value && (
                    <CheckCircle2 className="w-6 h-6 text-[#4783EF]" />
                  )}
                </motion.button>
              );
            })}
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
    </div>
  );
}
