import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Fingerprint, Scan, X, ShieldCheck } from 'lucide-react';

interface BiometricPromptProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticate: () => Promise<boolean>;
  type?: 'fingerprint' | 'face';
}

export function BiometricPrompt({
  isOpen,
  onClose,
  onAuthenticate,
  type = 'fingerprint',
}: BiometricPromptProps) {
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [error, setError] = useState('');
  const [pulseScale, setPulseScale] = useState(1);

  useEffect(() => {
    console.log('BiometricPrompt isOpen:', isOpen, 'isAuthenticating:', isAuthenticating);
    if (isOpen && !isAuthenticating) {
      // Auto-trigger authentication when prompt opens
      console.log('Auto-triggering authentication');
      handleAuthenticate();
    }
  }, [isOpen]);

  useEffect(() => {
    if (isAuthenticating) {
      // Pulse animation while authenticating
      const interval = setInterval(() => {
        setPulseScale((prev) => (prev === 1 ? 1.1 : 1));
      }, 800);
      return () => clearInterval(interval);
    }
  }, [isAuthenticating]);

  const handleAuthenticate = async () => {
    setIsAuthenticating(true);
    setError('');

    try {
      const success = await onAuthenticate();
      if (!success) {
        setError('Authentication failed. Please try again.');
        setIsAuthenticating(false);
      }
      // If success, the parent component will handle navigation
    } catch (err) {
      setError('Authentication failed. Please try again.');
      setIsAuthenticating(false);
    }
  };

  const Icon = type === 'face' ? Scan : Fingerprint;
  const title = type === 'face' ? 'Face ID' : 'Fingerprint';
  const description = type === 'face'
    ? 'Position your face in front of the camera'
    : 'Place your finger on the sensor';

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
          />

          {/* Modal */}
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6 pointer-events-none">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="bg-[#1A1F2E] border border-gray-700 rounded-3xl p-8 max-w-sm w-full pointer-events-auto shadow-2xl"
            >
              {/* Close Button */}
              <button
                onClick={onClose}
                className="absolute top-4 right-4 p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>

              {/* Icon */}
              <div className="flex justify-center mb-6">
                <motion.div
                  animate={{
                    scale: pulseScale,
                  }}
                  transition={{ duration: 0.8, ease: 'easeInOut' }}
                  className="relative"
                >
                  <div className="p-6 bg-gradient-to-br from-[#4783EF]/20 to-[#8523EC]/20 border border-[#4783EF]/30 rounded-full">
                    <Icon className="w-16 h-16 text-[#4783EF]" />
                  </div>

                  {/* Scanning animation rings */}
                  {isAuthenticating && (
                    <>
                      <motion.div
                        initial={{ scale: 1, opacity: 0.6 }}
                        animate={{ scale: 1.5, opacity: 0 }}
                        transition={{
                          duration: 1.5,
                          repeat: Infinity,
                          ease: 'easeOut',
                        }}
                        className="absolute inset-0 rounded-full border-2 border-[#4783EF]"
                      />
                      <motion.div
                        initial={{ scale: 1, opacity: 0.4 }}
                        animate={{ scale: 1.8, opacity: 0 }}
                        transition={{
                          duration: 1.5,
                          repeat: Infinity,
                          ease: 'easeOut',
                          delay: 0.5,
                        }}
                        className="absolute inset-0 rounded-full border-2 border-[#8523EC]"
                      />
                    </>
                  )}

                  {/* Success indicator */}
                  {!isAuthenticating && !error && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="absolute -bottom-2 -right-2 w-10 h-10 bg-green-500 rounded-full flex items-center justify-center border-2 border-[#1A1F2E]"
                    >
                      <ShieldCheck className="w-6 h-6 text-white" />
                    </motion.div>
                  )}
                </motion.div>
              </div>

              {/* Content */}
              <div className="text-center">
                <h3 className="text-xl font-bold mb-2">
                  {isAuthenticating ? `Verifying ${title}...` : error ? 'Authentication Failed' : `Sign in with ${title}`}
                </h3>

                {!error ? (
                  <p className="text-gray-400 text-sm mb-6">{description}</p>
                ) : (
                  <p className="text-red-400 text-sm mb-6">{error}</p>
                )}

                {/* Action Buttons */}
                <div className="space-y-3">
                  {error && (
                    <button
                      onClick={handleAuthenticate}
                      className="w-full py-3 bg-[#4783EF] text-white rounded-xl font-semibold hover:bg-[#4783EF]/90 transition-colors"
                    >
                      Try Again
                    </button>
                  )}

                  <button
                    onClick={onClose}
                    className="w-full py-3 bg-white/5 border border-gray-700 text-gray-300 rounded-xl font-medium hover:bg-white/10 transition-colors"
                  >
                    Use Password Instead
                  </button>
                </div>
              </div>

              {/* Security note */}
              <p className="text-xs text-gray-500 text-center mt-6">
                Your biometric data is processed securely on your device and never stored or transmitted.
              </p>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
