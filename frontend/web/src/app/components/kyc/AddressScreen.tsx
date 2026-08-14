import { useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, MapPin, Calendar } from 'lucide-react';
import { ProgressBar } from '../onboarding/ProgressBar';
import { toast } from 'sonner';

const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
  'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'Gombe', 'Imo', 'Jigawa',
  'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger',
  'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara', 'FCT',
];

export function AddressScreen() {
  const navigate = useNavigate();
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [dob, setDob] = useState('');

  const handleContinue = () => {
    if (!address || !city || !state || !dob) {
      toast.error('Please fill in all required fields');
      return;
    }

    const birthDate = new Date(dob);
    const age = (Date.now() - birthDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
    if (age < 18) {
      toast.error('You must be at least 18 years old');
      return;
    }

    // Store for NextOfKinScreen to submit with NOK + employment data
    sessionStorage.setItem('kyc_l2_address', JSON.stringify({ address, city, state, postalCode, dob }));
    navigate('/onboarding/employment');
  };

  const isValid = address && city && state && dob;

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white flex flex-col relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1689005047173-b43ff68072ed?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#0A0E1A]/75 via-[#1A1F2E]/70 to-[#8523EC]/25" />
      <div className="relative z-10 min-h-screen flex flex-col">
        <ProgressBar progress={50} />

        <div className="max-w-lg mx-auto px-6 py-6 flex flex-col flex-1">
          <div className="flex items-center gap-4 mb-8">
            <button onClick={() => navigate(-1)} className="p-2 hover:bg-white/5 rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-xl font-semibold">Address & Personal Info</h2>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="flex-1 overflow-y-auto"
          >
            <div className="mb-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-3 bg-[#8523EC]/20 border border-[#8523EC]/30 rounded-xl">
                  <MapPin className="w-8 h-8 text-[#8523EC]" />
                </div>
                <div className="px-3 py-1 bg-blue-500/20 border border-blue-500/30 rounded-full">
                  <span className="text-xs text-blue-400 font-medium">Level 2 KYC</span>
                </div>
              </div>
              <h1 className="text-2xl font-bold mb-2">Your address</h1>
              <p className="text-gray-400 text-sm">
                Confirm your real-world identity to unlock more features
              </p>
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm text-gray-400 mb-2">
                  Date of Birth <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().split('T')[0]}
                    className="w-full pl-12 pr-4 py-3 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8523EC] text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-2">
                  Street Address <span className="text-red-400">*</span>
                </label>
                <textarea
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Enter your full residential address"
                  rows={3}
                  className="w-full px-4 py-3 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8523EC] text-white placeholder-gray-500 resize-none"
                />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-2">
                  City <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Ikeja, Lekki"
                  className="w-full px-4 py-3 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8523EC] text-white placeholder-gray-500"
                />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-2">
                  State <span className="text-red-400">*</span>
                </label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full px-4 py-3 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8523EC] text-white"
                >
                  <option value="">Select state</option>
                  {NIGERIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-2">
                  Postal Code <span className="text-gray-500">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="100001"
                  maxLength={6}
                  className="w-full px-4 py-3 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8523EC] text-white placeholder-gray-500"
                />
              </div>
            </div>
          </motion.div>

          <button
            onClick={handleContinue}
            disabled={!isValid}
            className="w-full py-4 bg-[#8523EC] text-white rounded-2xl font-semibold text-lg hover:bg-[#8523EC]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#8523EC]/20 mt-auto"
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}
