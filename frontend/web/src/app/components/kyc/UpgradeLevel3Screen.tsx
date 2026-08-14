import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, ShieldCheck, CreditCard, Scan, User, CheckCircle, ExternalLink } from 'lucide-react';
import { useKYC } from '../../context/KYCContext';
import { toast } from 'sonner';
import { apiVerifyBvn, apiInitiateLiveness, apiRunPepCheck, ApiError } from '../../../lib/api';

type Step = 'info' | 'bvn' | 'liveness' | 'pep' | 'success';

export function UpgradeLevel3Screen() {
  const navigate = useNavigate();
  const { upgradeToLevel, refreshKycStatus } = useKYC();
  const [step, setStep] = useState<Step>('info');
  const [bvn, setBvn] = useState('');
  const [livenessUrl, setLivenessUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleBVNSubmit = async () => {
    if (bvn.length !== 11) {
      toast.error('BVN must be 11 digits');
      return;
    }

    setIsLoading(true);
    toast.loading('Verifying BVN…', { id: 'bvn-verify' });

    try {
      await apiVerifyBvn(bvn);
      toast.success('BVN verified!', { id: 'bvn-verify' });
      setStep('liveness');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'BVN verification failed. Please try again.';
      toast.error(msg, { id: 'bvn-verify' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleInitiateLiveness = async () => {
    setIsLoading(true);
    toast.loading('Preparing liveness check…', { id: 'liveness-init' });

    try {
      const session = await apiInitiateLiveness();
      setLivenessUrl(session.webUrl);
      toast.dismiss('liveness-init');
      // Open the liveness session in a new tab
      window.open(session.webUrl, '_blank', 'noopener');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not start liveness check. Please try again.';
      toast.error(msg, { id: 'liveness-init' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleLivenessDone = () => {
    // User confirms they completed the liveness session in the opened tab
    setStep('pep');
  };

  const handleRunPepCheck = async () => {
    setIsLoading(true);
    toast.loading('Running compliance screening…', { id: 'pep-check' });

    try {
      const result = await apiRunPepCheck();
      if (result.isPep) {
        toast.error('Your account requires manual review. Our team will contact you within 48 hours.', {
          id: 'pep-check',
          duration: 8000,
        });
        navigate('/');
        return;
      }
      await refreshKycStatus();
      upgradeToLevel(3);
      toast.success('Full KYC complete!', { id: 'pep-check' });
      setStep('success');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Compliance check failed. Please try again.';
      toast.error(msg, { id: 'pep-check' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1635776063043-ab23b4c226f6?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#0A0E1A]/70 via-[#4783EF]/25 to-[#8523EC]/30" />
      <div className="relative z-10 min-h-screen">
        <div className="bg-[#1A1F2E]/80 backdrop-blur-sm border-b border-gray-700 px-4 py-4">
          <div className="max-w-lg mx-auto flex items-center gap-4">
            <button onClick={() => navigate(-1)} className="p-2 hover:bg-white/10 rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-xl font-semibold">Upgrade to Level 3</h1>
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-8 space-y-6">

          {step === 'info' && (
            <>
              <div className="text-center space-y-4">
                <div className="w-20 h-20 bg-gradient-to-br from-[#4783EF] to-[#8523EC] rounded-2xl flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-10 h-10 text-white" />
                </div>
                <h2 className="text-2xl font-bold">Unlock Full Access</h2>
                <p className="text-gray-300">Complete Level 3 to increase limits to ₦5,000,000 per day.</p>
              </div>

              <div className="bg-[#1A1F2E] border border-gray-700 rounded-2xl p-6 space-y-4">
                <h3 className="font-bold">What We Need:</h3>
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-[#4783EF]/20 rounded-lg flex items-center justify-center">
                      <CreditCard className="w-4 h-4 text-[#4783EF]" />
                    </div>
                    <span className="text-sm">Bank Verification Number (BVN)</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-[#8523EC]/20 rounded-lg flex items-center justify-center">
                      <Scan className="w-4 h-4 text-[#8523EC]" />
                    </div>
                    <span className="text-sm">Liveness check (selfie verification)</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-green-500/20 rounded-lg flex items-center justify-center">
                      <User className="w-4 h-4 text-green-400" />
                    </div>
                    <span className="text-sm">Compliance screening</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setStep('bvn')}
                className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors shadow-lg shadow-[#4783EF]/20"
              >
                Start Upgrade
              </button>
            </>
          )}

          {step === 'bvn' && (
            <>
              <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-[#4783EF]/20 rounded-2xl flex items-center justify-center mx-auto">
                  <CreditCard className="w-8 h-8 text-[#4783EF]" />
                </div>
                <h2 className="text-2xl font-bold">Step 1 of 3: BVN</h2>
                <p className="text-gray-400">Your Bank Verification Number</p>
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-2">BVN (11 digits)</label>
                <input
                  type="text"
                  value={bvn}
                  onChange={(e) => setBvn(e.target.value.replace(/\D/g, '').slice(0, 11))}
                  placeholder="12345678901"
                  maxLength={11}
                  autoFocus
                  className="w-full px-4 py-4 bg-[#1A1F2E] border border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#4783EF] text-white placeholder-gray-500 font-mono text-lg tracking-wider"
                />
              </div>

              <div className="bg-[#1A1F2E] border border-gray-700/50 rounded-xl p-4">
                <p className="text-xs text-gray-400">
                  <strong className="text-[#4783EF]">Privacy:</strong> Your BVN is encrypted and used
                  only for identity verification in line with CBN guidelines.
                </p>
              </div>

              <button
                onClick={handleBVNSubmit}
                disabled={bvn.length !== 11 || isLoading}
                className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? 'Verifying…' : 'Verify BVN'}
              </button>
            </>
          )}

          {step === 'liveness' && (
            <>
              <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-[#8523EC]/20 rounded-2xl flex items-center justify-center mx-auto">
                  <Scan className="w-8 h-8 text-[#8523EC]" />
                </div>
                <h2 className="text-2xl font-bold">Step 2 of 3: Liveness</h2>
                <p className="text-gray-400">Complete a quick selfie check to confirm you're real</p>
              </div>

              <div className="bg-[#1A1F2E] border border-gray-700 rounded-2xl p-6 space-y-4">
                <p className="text-sm text-gray-300">
                  We'll open Smile Identity's secure liveness page in a new tab. Complete the selfie
                  check, then return here and tap "I've completed it".
                </p>
                <ul className="space-y-2 text-sm text-gray-400">
                  <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-[#8523EC]" />Ensure good lighting</li>
                  <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-[#8523EC]" />Remove glasses or hats</li>
                  <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-[#8523EC]" />Look directly at the camera</li>
                </ul>
              </div>

              {!livenessUrl ? (
                <button
                  onClick={handleInitiateLiveness}
                  disabled={isLoading}
                  className="w-full py-4 bg-[#8523EC] text-white rounded-2xl font-semibold text-lg hover:bg-[#8523EC]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  <ExternalLink className="w-5 h-5" />
                  {isLoading ? 'Preparing…' : 'Open Liveness Check'}
                </button>
              ) : (
                <div className="space-y-3">
                  <a
                    href={livenessUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-4 bg-[#8523EC]/20 border border-[#8523EC]/40 text-[#8523EC] rounded-2xl font-semibold text-lg hover:bg-[#8523EC]/30 transition-colors flex items-center justify-center gap-2"
                  >
                    <ExternalLink className="w-5 h-5" />
                    Reopen Liveness Page
                  </a>
                  <button
                    onClick={handleLivenessDone}
                    className="w-full py-4 bg-[#8523EC] text-white rounded-2xl font-semibold text-lg hover:bg-[#8523EC]/90 transition-colors"
                  >
                    I've Completed the Selfie Check
                  </button>
                </div>
              )}
            </>
          )}

          {step === 'pep' && (
            <>
              <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-green-500/20 rounded-2xl flex items-center justify-center mx-auto">
                  <User className="w-8 h-8 text-green-400" />
                </div>
                <h2 className="text-2xl font-bold">Step 3 of 3: Screening</h2>
                <p className="text-gray-400">Final compliance check before your account is fully verified</p>
              </div>

              <div className="bg-[#1A1F2E] border border-gray-700 rounded-2xl p-6">
                <p className="text-sm text-gray-300">
                  We run an automated compliance check in line with CBN AML/KYC regulations. This
                  takes only a few seconds.
                </p>
              </div>

              <button
                onClick={handleRunPepCheck}
                disabled={isLoading}
                className="w-full py-4 bg-gradient-to-r from-[#4783EF] to-[#8523EC] text-white rounded-2xl font-semibold text-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? 'Running check…' : 'Complete Verification'}
              </button>
            </>
          )}

          {step === 'success' && (
            <div className="text-center space-y-6 py-8">
              <div className="w-24 h-24 bg-green-500/20 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle className="w-12 h-12 text-green-500" />
              </div>
              <div>
                <h2 className="text-2xl font-bold mb-2">Welcome to Level 3!</h2>
                <p className="text-gray-400">You now have full access to all ZeDI features.</p>
              </div>
              <div className="bg-[#1A1F2E] border border-gray-700 rounded-2xl p-6">
                <div className="text-4xl font-bold text-[#4783EF] mb-2">₦5,000,000</div>
                <p className="text-sm text-gray-400">Daily Transaction Limit</p>
              </div>
              <button
                onClick={() => navigate('/')}
                className="w-full py-4 bg-[#4783EF] text-white rounded-2xl font-semibold text-lg hover:bg-[#4783EF]/90 transition-colors shadow-lg shadow-[#4783EF]/20"
              >
                Go to Dashboard
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
