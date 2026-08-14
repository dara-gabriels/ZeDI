import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, Eye, EyeOff, Mail, Lock, Fingerprint } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BiometricPrompt } from './BiometricPrompt';

export function LoginScreen() {
  const navigate = useNavigate();
  const { login, verifyLoginOtp, loginWithFingerprint, hasFingerprintEnabled } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showBiometricPrompt, setShowBiometricPrompt] = useState(false);
  const [showDebug, setShowDebug] = useState(false);

  // OTP step-up state
  const [otpRequired, setOtpRequired] = useState(false);
  const [otpCode, setOtpCode] = useState('');

  // Auto-show biometric prompt on load if enabled
  useEffect(() => {
    if (hasFingerprintEnabled) {
      setTimeout(() => setShowBiometricPrompt(true), 500);
    }
  }, [hasFingerprintEnabled]);

  const handleLogin = async () => {
    setError('');
    if (!email || !password) {
      setError('Please enter your email and password');
      return;
    }

    setIsLoading(true);
    const result = await login(email, password);
    setIsLoading(false);

    if (result.success) {
      navigate('/');
    } else if (result.requiresOtp) {
      setOtpRequired(true);
    } else {
      setError(result.error ?? 'Invalid email or password');
    }
  };

  const handleOtpVerify = async () => {
    setError('');
    if (otpCode.length !== 6) {
      setError('Please enter the 6-digit code sent to your email.');
      return;
    }
    setIsLoading(true);
    const success = await verifyLoginOtp(otpCode);
    setIsLoading(false);
    if (success) {
      navigate('/');
    } else {
      setError('Incorrect or expired code. Please try again.');
    }
  };

  const handleBiometricAuth = async (): Promise<boolean> => {
    setError('');
    const success = await loginWithFingerprint();
    if (success) {
      setTimeout(() => navigate('/'), 500);
      return true;
    }
    return false;
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      if (otpRequired) handleOtpVerify();
      else handleLogin();
    }
  };

  return (
    <>
      <BiometricPrompt
        isOpen={showBiometricPrompt}
        onClose={() => setShowBiometricPrompt(false)}
        onAuthenticate={handleBiometricAuth}
        type="fingerprint"
      />

      <div
        className="min-h-screen bg-[#0A0E1A] text-white relative"
        style={{
          backgroundImage: 'url(https://images.unsplash.com/photo-1615714880989-1b48c82d8f45?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-[#0A0E1A]/75 via-[#1A1F2E]/70 to-[#8523EC]/25"></div>
        <div className="relative z-10 min-h-screen">
          <div className="max-w-lg mx-auto px-6 py-8">

            {/* Header */}
            <div className="flex items-center mb-8">
              {otpRequired ? (
                <button
                  onClick={() => { setOtpRequired(false); setOtpCode(''); setError(''); }}
                  className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                >
                  <ArrowLeft className="w-6 h-6" />
                </button>
              ) : (
                <button
                  onClick={() => navigate('/onboarding/welcome')}
                  className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                >
                  <ArrowLeft className="w-6 h-6" />
                </button>
              )}
            </div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              {/* ── OTP step-up ─────────────────────────────────────────── */}
              {otpRequired ? (
                <>
                  <div className="mb-8">
                    <h1 className="text-3xl font-bold mb-2">Check your email</h1>
                    <p className="text-gray-400">
                      We sent a 6-digit code to <span className="text-white font-medium">{email}</span>.
                      Enter it below to continue.
                    </p>
                  </div>

                  <div className="space-y-5">
                    <div>
                      <label className="block text-sm text-gray-400 mb-2">Verification code</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                        onKeyPress={handleKeyPress}
                        placeholder="000000"
                        className="w-full bg-[#1A1F2E] border border-gray-700 rounded-xl py-4 px-6 text-white text-center text-2xl tracking-widest placeholder:text-gray-600 focus:outline-none focus:border-[#4783EF] transition-colors"
                        autoFocus
                      />
                    </div>

                    {error && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-red-500/10 border border-red-500/20 rounded-xl p-4"
                      >
                        <p className="text-red-400 text-sm">{error}</p>
                      </motion.div>
                    )}

                    <button
                      onClick={handleOtpVerify}
                      disabled={isLoading || otpCode.length !== 6}
                      className="w-full py-4 bg-[#4783EF] text-white rounded-xl font-semibold hover:bg-[#4783EF]/90 transition-colors shadow-lg shadow-[#4783EF]/20 disabled:opacity-50"
                    >
                      {isLoading ? 'Verifying…' : 'Verify code'}
                    </button>
                  </div>
                </>
              ) : (
                /* ── Email + password ──────────────────────────────────── */
                <>
                  <div className="mb-8">
                    <h1 className="text-3xl font-bold mb-2">Welcome back</h1>
                    <p className="text-gray-400">Sign in to your ZeDI account</p>
                    {hasFingerprintEnabled && (
                      <div className="mt-3 flex items-center gap-2 text-sm">
                        <motion.div
                          animate={{ scale: [1, 1.2, 1] }}
                          transition={{ duration: 2, repeat: Infinity }}
                          className="w-2 h-2 rounded-full bg-green-400"
                        />
                        <span className="text-green-400 font-medium">Biometric login enabled</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-5">
                    {/* Biometric Login Button (if enabled) */}
                    {hasFingerprintEnabled && (
                      <>
                        <motion.button
                          onClick={() => setShowBiometricPrompt(true)}
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          className="w-full bg-gradient-to-r from-[#4783EF] to-[#8523EC] rounded-xl p-6 hover:opacity-90 transition-opacity relative overflow-hidden"
                        >
                          <motion.div
                            animate={{ x: ['-100%', '100%'] }}
                            transition={{ duration: 2, repeat: Infinity, repeatDelay: 1, ease: 'linear' }}
                            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                          />
                          <div className="flex items-center justify-center gap-3 relative z-10">
                            <Fingerprint className="w-6 h-6" />
                            <span className="font-semibold">Sign in with Biometric</span>
                          </div>
                        </motion.button>

                        <p className="text-xs text-center text-gray-500">
                          The biometric prompt will appear automatically when you open this page
                        </p>

                        <div className="relative">
                          <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-gray-700"></div>
                          </div>
                          <div className="relative flex justify-center text-sm">
                            <span className="px-4 bg-[#0A0E1A] text-gray-500">or continue with email</span>
                          </div>
                        </div>
                      </>
                    )}

                    {/* Email Input */}
                    <div>
                      <label className="block text-sm text-gray-400 mb-2">Email address</label>
                      <div className="relative">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          onKeyPress={handleKeyPress}
                          placeholder="your.email@example.com"
                          className="w-full bg-[#1A1F2E] border border-gray-700 rounded-xl py-4 pl-12 pr-4 text-white placeholder:text-gray-500 focus:outline-none focus:border-[#4783EF] transition-colors"
                          autoComplete="email"
                        />
                      </div>
                    </div>

                    {/* Password Input */}
                    <div>
                      <label className="block text-sm text-gray-400 mb-2">Password</label>
                      <div className="relative">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          onKeyPress={handleKeyPress}
                          placeholder="Enter your password"
                          className="w-full bg-[#1A1F2E] border border-gray-700 rounded-xl py-4 pl-12 pr-12 text-white placeholder:text-gray-500 focus:outline-none focus:border-[#4783EF] transition-colors"
                          autoComplete="current-password"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition-colors"
                        >
                          {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                      </div>
                    </div>

                    {/* Forgot Password */}
                    <div className="text-right">
                      <button
                        type="button"
                        onClick={() => navigate('/forgot-password')}
                        className="text-sm text-[#4783EF] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>

                    {/* Error Message */}
                    {error && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-red-500/10 border border-red-500/20 rounded-xl p-4"
                      >
                        <p className="text-red-400 text-sm">{error}</p>
                      </motion.div>
                    )}

                    {/* Login Button */}
                    <button
                      onClick={handleLogin}
                      disabled={isLoading}
                      className="w-full py-4 bg-[#4783EF] text-white rounded-xl font-semibold hover:bg-[#4783EF]/90 transition-colors shadow-lg shadow-[#4783EF]/20 disabled:opacity-50"
                    >
                      {isLoading ? 'Signing in…' : 'Sign in'}
                    </button>

                    {/* Sign Up Link */}
                    <p className="text-center text-sm text-gray-400 mt-4">
                      Don't have an account?{' '}
                      <button
                        onClick={() => navigate('/onboarding/welcome')}
                        className="text-[#4783EF] font-semibold hover:underline"
                      >
                        Sign up
                      </button>
                    </p>

                    {/* Debug Panel Toggle */}
                    <button
                      onClick={() => setShowDebug(!showDebug)}
                      className="mt-6 text-xs text-gray-600 hover:text-gray-400 transition-colors text-center w-full"
                    >
                      {showDebug ? 'Hide' : 'Show'} Debug Info
                    </button>

                    {/* Debug Panel */}
                    {showDebug && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="mt-4 bg-[#1A1F2E] border border-gray-700 rounded-xl p-4 text-xs font-mono"
                      >
                        <div className="space-y-2">
                          <div className="flex justify-between">
                            <span className="text-gray-500">Biometric Enabled:</span>
                            <span className={hasFingerprintEnabled ? 'text-green-400' : 'text-red-400'}>
                              {hasFingerprintEnabled ? 'YES' : 'NO'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-500">Prompt Showing:</span>
                            <span className={showBiometricPrompt ? 'text-green-400' : 'text-gray-400'}>
                              {showBiometricPrompt ? 'YES' : 'NO'}
                            </span>
                          </div>
                          <div className="pt-2 border-t border-gray-700">
                            <p className="text-gray-500 mb-2">Quick Actions:</p>
                            <button
                              onClick={() => setShowBiometricPrompt(true)}
                              className="w-full py-2 bg-[#4783EF]/20 text-[#4783EF] rounded-lg hover:bg-[#4783EF]/30 transition-colors"
                            >
                              Force Open Biometric
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          </div>
        </div>
      </div>
    </>
  );
}
