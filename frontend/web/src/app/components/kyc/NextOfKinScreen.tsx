import { useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, Users, Phone } from 'lucide-react';
import { ProgressBar } from '../onboarding/ProgressBar';
import { toast } from 'sonner';

export function NextOfKinScreen() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState('');

  const handleContinue = () => {
    if (!name || !phone || !relationship) {
      toast.error('Please fill in all fields');
      return;
    }
    if (phone.length < 10) {
      toast.error('Please enter a valid phone number');
      return;
    }

    // Store next of kin data; Level 2 KYC is submitted in OnboardingSuccessScreen
    // after signup, when the user has an access token.
    sessionStorage.setItem('kyc_l2_nextofkin', JSON.stringify({
      nextOfKinName: name,
      nextOfKinPhone: phone.startsWith('0') ? phone : `0${phone}`,
      nextOfKinRelationship: relationship,
    }));

    navigate('/onboarding/kyc-complete');
  };

  const isValid = name && phone && phone.length >= 10 && relationship;

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white flex flex-col relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1635776062127-d379bfcba9f8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-[#0A0E1A]/75 via-[#1A1F2E]/70 to-[#4783EF]/25" />
      <div className="relative z-10 min-h-screen flex flex-col">
        <ProgressBar progress={60} />

        <div className="max-w-lg mx-auto px-6 py-6 flex flex-col flex-1">
          <div className="flex items-center gap-4 mb-8">
            <button onClick={() => navigate(-1)} className="p-2 hover:bg-white/5 rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-xl font-semibold">Emergency Contact</h2>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="flex-1"
          >
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-3 bg-[#8523EC]/20 border border-[#8523EC]/30 rounded-xl">
                  <Users className="w-8 h-8 text-[#8523EC]" />
                </div>
                <div className="px-3 py-1 bg-yellow-500/20 border border-yellow-500/30 rounded-full">
                  <span className="text-xs text-yellow-400 font-medium">Final Step</span>
                </div>
              </div>
              <h1 className="text-2xl font-bold mb-3">Next of Kin</h1>
              <p className="text-gray-400">
                Add an emergency contact. This completes your Level 2 KYC.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">Full Name <span className="text-red-400">*</span></label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full px-4 py-3 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8523EC] text-white placeholder-gray-500"
                />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-2">Relationship <span className="text-red-400">*</span></label>
                <select
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="w-full px-4 py-3 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8523EC] text-white"
                >
                  <option value="">Select relationship</option>
                  <option value="Parent">Parent</option>
                  <option value="Sibling">Sibling</option>
                  <option value="Spouse">Spouse</option>
                  <option value="Child">Child</option>
                  <option value="Friend">Friend</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-2">Phone Number <span className="text-red-400">*</span></label>
                <div className="flex gap-3">
                  <div className="px-4 py-3 bg-[#1A1F2E] border border-gray-700 rounded-xl font-mono text-gray-400">
                    +234
                  </div>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="8012345678"
                    maxLength={10}
                    className="flex-1 px-4 py-3 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8523EC] text-white placeholder-gray-500 font-mono"
                  />
                </div>
              </div>

              <div className="bg-[#1A1F2E] border border-gray-700/50 rounded-xl p-4">
                <div className="flex items-start gap-3">
                  <Phone className="w-5 h-5 text-[#8523EC] mt-0.5 flex-shrink-0" />
                  <p className="text-xs text-gray-400">
                    Your next of kin can help with account recovery if you lose access.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          <button
            onClick={handleContinue}
            disabled={!isValid}
            className="w-full py-4 bg-[#8523EC] text-white rounded-2xl font-semibold text-lg hover:bg-[#8523EC]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#8523EC]/20 mt-6"
          >
            {'Complete Level 2 KYC'}
          </button>
        </div>
      </div>
    </div>
  );
}
