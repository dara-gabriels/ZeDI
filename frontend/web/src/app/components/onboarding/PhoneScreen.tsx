import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, Phone } from 'lucide-react';
import { useOnboarding } from '../../context/OnboardingContext';
import { ProgressBar } from './ProgressBar';
import { toast } from 'sonner';
import { apiSendPhoneOtp, ApiError } from '../../../lib/api';

export function PhoneScreen() {
  const navigate = useNavigate();
  const { updateData, data, setProgress } = useOnboarding();
  const [countryCode, setCountryCode] = useState('+234');
  const [phoneNumber, setPhoneNumber] = useState(data.phoneNumber);

  useEffect(() => {
    setProgress(87.5);
  }, [setProgress]);

  const [isSending, setIsSending] = useState(false);

  const validatePhoneFormat = (num: string): boolean => {
    // Must be exactly 10 digits
    if (num.length !== 10) return false;
    // Nigerian mobile prefixes: 70, 80, 81, 90, 91
    const validPrefixes = ['70', '80', '81', '90', '91'];
    const prefix = num.slice(0, 2);
    return validPrefixes.includes(prefix);
  };

  const handleContinue = async () => {
    // Clean the phone number: remove leading +234, 234, or 0
    let cleanNumber = phoneNumber;
    if (cleanNumber.startsWith('+234')) cleanNumber = cleanNumber.slice(4);
    if (cleanNumber.startsWith('234')) cleanNumber = cleanNumber.slice(3);
    if (cleanNumber.startsWith('0')) cleanNumber = cleanNumber.slice(1);

    if (!validatePhoneFormat(cleanNumber)) {
      toast.error('Please enter a valid Nigerian mobile number (e.g., 8012345678)');
      return;
    }

    const fullPhone = `${countryCode}${cleanNumber}`;
    setIsSending(true);
    try {
      await apiSendPhoneOtp(fullPhone);
      updateData('phoneNumber', fullPhone);
      navigate('/onboarding/otp');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to send code. Please try again.';
      toast.error(msg);
    } finally {
      setIsSending(false);
    }
  };

  const cleanNum = phoneNumber.startsWith('0') ? phoneNumber.slice(1) : phoneNumber;
  const isValid = validatePhoneFormat(cleanNum.replace(/\D/g, ''));

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white flex flex-col relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1614850523425-eec693b15af5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-[#0A0E1A]/75 via-[#1A1F2E]/70 to-[#10B981]/20"></div>
      <div className="relative z-10 min-h-screen flex flex-col">
      <ProgressBar progress={87.5} />

      <div className="max-w-lg mx-auto px-6 py-6 flex flex-col flex-1">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={() => navigate(-1)}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-xl font-semibold">Phone Verification</h2>
        </div>

        {/* Content */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex-1"
        >
          <div className="mb-8">
            <Phone className="w-12 h-12 text-[#4783EF] mb-4" />
            <h1 className="text-2xl font-bold mb-3">Enter your phone number</h1>
            <p className="text-gray-400">
              We'll send you a 6-digit verification code to confirm it's you.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm text-gray-400 mb-2">Country Code</label>
              <select
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="w-full px-4 py-4 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#4783EF] text-white"
              >
                <option value="+234">🇳🇬 Nigeria (+234)</option>
                <option value="+1">🇺🇸 United States (+1)</option>
                <option value="+44">🇬🇧 United Kingdom (+44)</option>
                <option value="+91">🇮🇳 India (+91)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-2">Phone Number</label>
              <div className="flex gap-3">
                <div className="px-4 py-4 bg-[#1A1F2E] border border-gray-700 rounded-xl font-mono text-gray-400">
                  {countryCode}
                </div>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="8012345678"
                  maxLength={10}
                  autoFocus
                  className="flex-1 px-4 py-4 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#4783EF] text-white placeholder-gray-500 font-mono"
                />
              </div>
              <p className="text-xs text-gray-500 mt-2">
                Enter your number without the country code
              </p>
            </div>

            <div className="bg-[#1A1F2E] border border-gray-700/50 rounded-xl p-4">
              <p className="text-sm text-gray-400">
                Standard SMS rates may apply. We'll never share your number with third parties.
              </p>
            </div>
          </div>
        </motion.div>

        {/* CTA */}
        <button
          onClick={handleContinue}
          disabled={!isValid || isSending}
          className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#4783EF]/20 mt-auto"
        >
          {isSending ? 'Sending…' : 'Send Verification Code'}
        </button>
      </div>
      </div>
    </div>
  );
}
