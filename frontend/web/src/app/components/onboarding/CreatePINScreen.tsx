import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Delete, Lock, ShieldCheck } from 'lucide-react';
import { useOnboarding } from '../../context/OnboardingContext';
import { ProgressBar } from './ProgressBar';

type Stage = 'create' | 'confirm';

export function CreatePINScreen() {
  const navigate = useNavigate();
  const { updateData, setProgress } = useOnboarding();

  const [stage, setStage] = useState<Stage>('create');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);

  useEffect(() => {
    setProgress(95);
  }, [setProgress]);

  const currentPin = stage === 'create' ? pin : confirmPin;
  const setCurrentPin = stage === 'create' ? setPin : setConfirmPin;

  const handlePress = (digit: string) => {
    if (currentPin.length >= 4) return;
    setError('');
    const next = currentPin + digit;
    setCurrentPin(next);

    if (next.length === 4) {
      if (stage === 'create') {
        // Move to confirm after a brief pause
        setTimeout(() => {
          setStage('confirm');
          setConfirmPin('');
        }, 300);
      } else {
        // Check match
        setTimeout(() => {
          if (next === pin) {
            updateData('pin', pin);
            navigate('/onboarding/success');
          } else {
            setShake(true);
            setError("PINs don't match. Try again.");
            setTimeout(() => {
              setShake(false);
              setConfirmPin('');
            }, 600);
          }
        }, 300);
      }
    }
  };

  const handleDelete = () => {
    setError('');
    setCurrentPin((prev) => prev.slice(0, -1));
  };

  const handleBack = () => {
    if (stage === 'confirm') {
      setStage('create');
      setPin('');
      setConfirmPin('');
      setError('');
    } else {
      navigate(-1);
    }
  };

  const numpad = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['', '0', 'del'],
  ];

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white flex flex-col relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1689005047173-b43ff68072ed?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-[#0A0E1A]/75 via-[#1A1F2E]/70 to-[#8523EC]/25"></div>
      <div className="relative z-10 min-h-screen flex flex-col">
      <ProgressBar progress={95} />

      <div className="max-w-lg mx-auto px-6 py-6 flex flex-col flex-1">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={handleBack}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-xl font-semibold">
            {stage === 'create' ? 'Create Transaction PIN' : 'Confirm PIN'}
          </h2>
        </div>

        {/* Content */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex-1 flex flex-col items-center"
        >
          {/* Icon */}
          <motion.div
            key={stage}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="mb-6 p-5 bg-gradient-to-br from-[#4783EF]/20 to-[#8523EC]/20 border border-[#4783EF]/30 rounded-full"
          >
            {stage === 'create' ? (
              <Lock className="w-12 h-12 text-[#4783EF]" />
            ) : (
              <ShieldCheck className="w-12 h-12 text-[#8523EC]" />
            )}
          </motion.div>

          <AnimatePresence mode="wait">
            <motion.div
              key={stage}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              className="text-center mb-8"
            >
              <h1 className="text-2xl font-bold mb-3">
                {stage === 'create'
                  ? 'Set your 4-digit PIN'
                  : 'Re-enter your PIN'}
              </h1>
              <p className="text-gray-400">
                {stage === 'create'
                  ? 'This PIN authorises all your transactions. Keep it secret.'
                  : 'Confirm your PIN to make sure you entered it correctly.'}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* PIN dots */}
          <motion.div
            animate={shake ? { x: [-8, 8, -8, 8, -5, 5, 0] } : {}}
            transition={{ duration: 0.5 }}
            className="flex gap-4 mb-4"
          >
            {Array.from({ length: 4 }).map((_, i) => (
              <motion.div
                key={i}
                animate={{
                  scale: currentPin.length > i ? 1.15 : 1,
                  backgroundColor:
                    currentPin.length > i ? '#4783EF' : 'rgba(10, 14, 26, 0)',
                  borderColor:
                    currentPin.length > i ? '#4783EF' : '#374151',
                }}
                transition={{ duration: 0.15 }}
                className="w-14 h-14 rounded-xl border-2 flex items-center justify-center"
              >
                {currentPin.length > i && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="w-4 h-4 rounded-full bg-white"
                  />
                )}
              </motion.div>
            ))}
          </motion.div>

          {/* Error */}
          <AnimatePresence>
            {error && (
              <motion.p
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="text-red-400 text-sm mb-4 text-center"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>

          {/* Numpad */}
          <div className="w-full max-w-xs mt-6">
            {numpad.map((row, rowIdx) => (
              <div key={rowIdx} className="flex justify-center gap-4 mb-4">
                {row.map((key, colIdx) => {
                  if (key === '') {
                    return <div key={colIdx} className="w-20 h-16" />;
                  }
                  if (key === 'del') {
                    return (
                      <motion.button
                        key={colIdx}
                        whileTap={{ scale: 0.9 }}
                        onClick={handleDelete}
                        className="w-20 h-16 flex items-center justify-center rounded-2xl bg-[#1A1F2E] border border-gray-700/50 hover:bg-[#252B3D] transition-colors"
                      >
                        <Delete className="w-6 h-6 text-gray-400" />
                      </motion.button>
                    );
                  }
                  return (
                    <motion.button
                      key={colIdx}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => handlePress(key)}
                      className="w-20 h-16 flex flex-col items-center justify-center rounded-2xl bg-[#1A1F2E] border border-gray-700/50 hover:bg-[#252B3D] active:bg-[#4783EF]/20 transition-colors"
                    >
                      <span className="text-2xl font-semibold text-white">{key}</span>
                    </motion.button>
                  );
                })}
              </div>
            ))}
          </div>

          <p className="text-xs text-gray-500 text-center mt-4 max-w-xs">
            Your PIN is encrypted and never stored in plain text. You'll use it to authorise every transaction.
          </p>
        </motion.div>
      </div>
      </div>
    </div>
  );
}
