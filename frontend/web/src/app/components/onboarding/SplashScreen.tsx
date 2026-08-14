import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';

export function SplashScreen() {
  const navigate = useNavigate();
  const { isAuthenticated, isInitialising } = useAuth();

  useEffect(() => {
    if (isInitialising) return; // wait for session restore to finish

    const timer = setTimeout(() => {
      if (isAuthenticated) {
        navigate('/', { replace: true });
      } else {
        const onboardingDone = localStorage.getItem('zedi_onboarding_complete') === 'true';
        navigate(onboardingDone ? '/login' : '/onboarding/welcome', { replace: true });
      }
    }, 2500);

    return () => clearTimeout(timer);
  }, [navigate, isAuthenticated, isInitialising]);

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center relative overflow-hidden">
      {/* Subtle animated background effect */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-1/4 -left-20 w-96 h-96 bg-[#4783EF]/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 -right-20 w-96 h-96 bg-[#8523EC]/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
      </div>

      {/* Large Watermark Logo - Half screen size */}
      <div
        className="absolute bottom-0 right-0 w-1/2 h-1/2 pointer-events-none"
        style={{
          backgroundImage: 'url(/assets/zedi-watermark.png)',
          backgroundSize: 'contain',
          backgroundPosition: 'bottom right',
          backgroundRepeat: 'no-repeat',
          opacity: 0.4,
        }}
      />

      <div className="relative z-10">
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          className="flex flex-col items-center"
        >
          {/* ZeDI Logo - Standalone, no card container */}
          <div className="text-center">
            <motion.img
              src="/assets/zedi-logo.png"
              alt="ZeDI"
              className="w-40 h-40 mx-auto mb-4 object-contain drop-shadow-2xl"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
            />
            <motion.h1
              className="text-5xl font-bold bg-gradient-to-r from-[#4783EF] via-[#8523EC] to-[#C3B7E2] bg-clip-text text-transparent"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.4 }}
            >
              ZeDI
            </motion.h1>
            <motion.p
              className="text-[#4783EF] text-sm mt-3 tracking-widest uppercase"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.6 }}
            >
              Spend with Intention
            </motion.p>
          </div>

          {/* Loading indicator */}
          <motion.div
            className="mt-8 flex gap-2"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8 }}
          >
            {[0, 1, 2].map((i) => (
              <motion.div
                key={i}
                className="w-2 h-2 rounded-full bg-[#4783EF]"
                animate={{
                  scale: [1, 1.5, 1],
                  opacity: [0.5, 1, 0.5],
                }}
                transition={{
                  duration: 1.5,
                  repeat: Infinity,
                  delay: i * 0.2,
                }}
              />
            ))}
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}
