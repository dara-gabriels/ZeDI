import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const slides = [
  {
    image: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=600',
    title: 'Smart Budgeting',
    description: 'Take control of your spending with intelligent expense tracking',
  },
  {
    image: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=600',
    title: 'Support Your Circle',
    description: 'Send money to family and friends instantly across Nigeria',
  },
  {
    image: 'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=600',
    title: 'Grow Your Savings',
    description: 'Set goals, lock funds, and watch your wealth grow securely',
  },
];

export function WelcomeScreen() {
  const navigate = useNavigate();
  const [currentSlide, setCurrentSlide] = useState(0);

  // Auto-advance slides
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev: number) => (prev + 1) % slides.length);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  const nextSlide = () => setCurrentSlide((prev: number) => (prev + 1) % slides.length);
  const prevSlide = () => setCurrentSlide((prev: number) => (prev - 1 + slides.length) % slides.length);

  return (
    <div className="min-h-screen bg-[#0A0E1A] text-white overflow-hidden relative">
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

      {/* Subtle gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0A0E1A]/80 via-transparent to-[#0A0E1A]/90" />

      <div className="relative z-10 h-screen">
        <div className="max-w-lg mx-auto px-6 py-6 flex flex-col h-screen">
          {/* Logo - Smaller, compact */}
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="flex justify-center mb-4"
          >
            <div className="text-center">
              <img
                src="/assets/zedi-logo.png"
                alt="ZeDI"
                className="w-20 h-20 mx-auto mb-1 object-contain drop-shadow-2xl"
              />
              <h2 className="text-2xl font-bold bg-gradient-to-r from-[#4783EF] via-[#8523EC] to-[#C3B7E2] bg-clip-text text-transparent">
                ZeDI
              </h2>
            </div>
          </motion.div>

          {/* Compact Carousel - Smaller aspect ratio */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="relative mb-4"
          >
            <div className="overflow-hidden rounded-2xl">
              <motion.div
                className="flex"
                animate={{ x: `-${currentSlide * 100}%` }}
                transition={{ duration: 0.5, ease: 'easeInOut' }}
              >
                {slides.map((slide, index) => (
                  <div
                    key={index}
                    className="w-full flex-shrink-0 relative"
                    style={{ aspectRatio: '16/10' }}
                  >
                    <img
                      src={slide.image}
                      alt={slide.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A0E1A] via-[#0A0E1A]/40 to-transparent" />
                    <div className="absolute bottom-0 left-0 right-0 p-4">
                      <h3 className="text-xl font-bold text-white mb-1">{slide.title}</h3>
                      <p className="text-sm text-gray-300">{slide.description}</p>
                    </div>
                  </div>
                ))}
              </motion.div>
            </div>

            {/* Navigation Arrows */}
            <button
              onClick={prevSlide}
              className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center hover:bg-black/70 transition-colors"
            >
              <ChevronLeft className="w-5 h-5 text-white" />
            </button>
            <button
              onClick={nextSlide}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center hover:bg-black/70 transition-colors"
            >
              <ChevronRight className="w-5 h-5 text-white" />
            </button>

            {/* Dots Indicator */}
            <div className="flex justify-center gap-2 mt-3">
              {slides.map((_, index) => (
                <button
                  key={index}
                  onClick={() => setCurrentSlide(index)}
                  className={`w-2 h-2 rounded-full transition-all ${
                    index === currentSlide
                      ? 'bg-[#4783EF] w-5'
                      : 'bg-white/30 hover:bg-white/50'
                  }`}
                />
              ))}
            </div>
          </motion.div>

        {/* Content - Compact */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4 }}
          className="flex-1 flex flex-col justify-end pb-4"
        >
          <h1 className="text-3xl font-bold mb-2 text-center bg-gradient-to-r from-[#4783EF] via-[#8523EC] to-[#C3B7E2] bg-clip-text text-transparent">
            Spend with Intention.
          </h1>

          <p className="text-base text-gray-300 text-center mb-6 leading-relaxed">
            Take control of your budget, support your circle, and grow with ZeDI.
          </p>

          <div className="space-y-3">
            <button
              onClick={() => navigate('/onboarding/signup')}
              className="w-full py-3.5 bg-[#4783EF] text-white rounded-2xl font-semibold text-base hover:bg-[#4783EF]/90 transition-colors shadow-lg shadow-[#4783EF]/20"
            >
              Create Account
            </button>

            <button
              onClick={() => navigate('/login')}
              className="w-full py-3.5 bg-transparent border-2 border-gray-600 text-gray-300 rounded-2xl font-medium hover:border-gray-500 transition-colors"
            >
              Sign In
            </button>
          </div>
        </motion.div>
      </div>
      </div>
    </div>
  );
}
