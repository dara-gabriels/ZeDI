import { useNavigate, useSearchParams } from 'react-router';
import { motion } from 'motion/react';
import { CheckCircle, ArrowRight, TrendingUp, Shield } from 'lucide-react';
import { useKYC } from '../../context/KYCContext';

export function KYCLevelUpScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { getKYCLevelName, getTransactionLimit } = useKYC();

  const level = parseInt(searchParams.get('level') || '2');

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const getLevelInfo = () => {
    switch (level) {
      case 1:
        return {
          title: 'Basic Account Activated!',
          description: 'You can now start using ZeDI with basic features',
          features: [
            'Wallet creation',
            `Transaction limit: ${formatCurrency(50000)}`,
            'View-only + basic spend features',
          ],
          nextLevel: 'Level 2: Verified Identity',
          nextLevelDescription: 'Unlock bill payments and Tree spending',
          color: '#4783EF',
        };
      case 2:
        return {
          title: 'Identity Verified!',
          description: 'Your account has been upgraded with enhanced features',
          features: [
            `Transaction limit: ${formatCurrency(500000)}`,
            'Bill payments (electricity, airtime, data)',
            'Tree spending activation',
          ],
          nextLevel: 'Level 3: Full KYC',
          nextLevelDescription: 'Unlock high transaction limits and advanced services',
          color: '#8523EC',
        };
      case 3:
        return {
          title: 'Full KYC Complete!',
          description: 'You have access to all ZeDI features',
          features: [
            `Transaction limit: ${formatCurrency(5000000)}`,
            'Full wallet functionality',
            'Access to advanced ZeDI services',
          ],
          nextLevel: null,
          nextLevelDescription: '',
          color: '#093BE7',
        };
      default:
        return {
          title: 'Level Up!',
          description: '',
          features: [],
          nextLevel: null,
          nextLevelDescription: '',
          color: '#4783EF',
        };
    }
  };

  const info = getLevelInfo();

  const handleContinue = () => {
    navigate('/');
  };

  const handleUpgrade = () => {
    if (level === 2) {
      navigate('/kyc/bvn');
    }
  };

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white flex flex-col overflow-hidden relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1635776063043-ab23b4c226f6?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#0A0E1A]/70 via-[#4783EF]/25 to-[#8523EC]/30" />
      <div className="relative z-10 min-h-screen flex flex-col">
      <div className="max-w-lg mx-auto px-6 py-10 flex flex-col flex-1">
        {/* Hero */}
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, type: 'spring' }}
          className="flex flex-col items-center text-center mb-8"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}
            className="relative mb-6"
          >
            <div
              className="w-28 h-28 rounded-full flex items-center justify-center shadow-2xl"
              style={{ backgroundColor: `${info.color}20`, border: `2px solid ${info.color}` }}
            >
              <Shield className="w-14 h-14" style={{ color: info.color }} />
            </div>
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.5, duration: 0.4 }}
              className="absolute -bottom-2 -right-2 w-10 h-10 bg-green-500 rounded-full flex items-center justify-center border-2 border-[#0A0E1A]"
            >
              <CheckCircle className="w-6 h-6 text-white fill-white" />
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.5 }}
          >
            <h1 className="text-3xl font-bold mb-3">{info.title}</h1>
            <p className="text-gray-400 text-base mb-2">{info.description}</p>
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-green-500/20 border border-green-500/30 rounded-full">
              <span className="text-sm text-green-400 font-medium">{getKYCLevelName()}</span>
              <span className="text-xs text-green-400">
                • Limit: {formatCurrency(getTransactionLimit())}
              </span>
            </div>
          </motion.div>
        </motion.div>

        {/* Features */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.5 }}
          className="space-y-3 mb-8"
        >
          <h3 className="text-sm font-semibold text-gray-400 mb-3">What you unlocked:</h3>
          {info.features.map((feature, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.7 + idx * 0.1, duration: 0.4 }}
              className="flex items-center gap-3 bg-[#1A1F2E] border border-gray-700/50 rounded-xl p-4"
            >
              <CheckCircle className="w-5 h-5 text-green-400 flex-shrink-0" />
              <span className="text-sm">{feature}</span>
            </motion.div>
          ))}
        </motion.div>

        {/* Next Level (if available) */}
        {info.nextLevel && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1 }}
            className="bg-gradient-to-br from-[#093BE7]/10 to-[#8523EC]/10 border border-[#093BE7]/20 rounded-2xl p-5 mb-6"
          >
            <div className="flex items-start gap-3 mb-3">
              <TrendingUp className="w-5 h-5 text-[#093BE7] mt-0.5" />
              <div>
                <h4 className="font-semibold text-sm mb-1">{info.nextLevel}</h4>
                <p className="text-xs text-gray-400">{info.nextLevelDescription}</p>
              </div>
            </div>
            <button
              onClick={handleUpgrade}
              className="w-full py-3 bg-[#093BE7]/20 border border-[#093BE7]/30 text-[#093BE7] rounded-xl hover:bg-[#093BE7]/30 transition-colors text-sm font-medium"
            >
              Upgrade to Level {level + 1}
            </button>
          </motion.div>
        )}

        {/* CTA */}
        <motion.button
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9, duration: 0.4 }}
          onClick={handleContinue}
          className="w-full py-4 mt-auto bg-gradient-to-r from-[#4783EF] to-[#8523EC] text-white rounded-2xl font-semibold text-lg flex items-center justify-center gap-3 shadow-lg shadow-[#4783EF]/30 hover:opacity-90 transition-opacity"
        >
          Continue to ZeDI
          <ArrowRight className="w-5 h-5" />
        </motion.button>
      </div>
      </div>
    </div>
  );
}
