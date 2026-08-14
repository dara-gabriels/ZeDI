import { useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, Lock, CheckCircle, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { apiChangePin, ApiError } from '../../../lib/api';

const PIN_LENGTH = 6;

export function ChangePINScreen() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'current' | 'new' | 'confirm' | 'success'>('current');
  const [currentPin, setCurrentPin] = useState(Array(PIN_LENGTH).fill(''));
  const [newPin, setNewPin] = useState(Array(PIN_LENGTH).fill(''));
  const [confirmPin, setConfirmPin] = useState(Array(PIN_LENGTH).fill(''));
  const [showPin, setShowPin] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  const handlePinChange = (
    index: number,
    value: string,
    pinArray: string[],
    setPinArray: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    if (value.length > 1) return;
    if (!/^\d*$/.test(value)) return;

    const updated = [...pinArray];
    updated[index] = value;
    setPinArray(updated);

    if (value && index < PIN_LENGTH - 1) {
      document.getElementById(`pin-${step}-${index + 1}`)?.focus();
    }

    if (updated.every((d) => d !== '') && index === PIN_LENGTH - 1) {
      handleStepComplete(updated.join(''));
    }
  };

  const handleStepComplete = async (pin: string) => {
    if (step === 'current') {
      setStep('new');
    } else if (step === 'new') {
      setStep('confirm');
    } else if (step === 'confirm') {
      const newPinStr = newPin.join('');
      if (pin !== newPinStr) {
        toast.error('PINs do not match');
        setConfirmPin(Array(PIN_LENGTH).fill(''));
        return;
      }
      setIsVerifying(true);
      try {
        await apiChangePin(currentPin.join(''), newPinStr);
        setStep('success');
        toast.success('PIN changed successfully!');
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : 'Failed to change PIN';
        toast.error(msg);
        if (err instanceof ApiError && err.status === 401) {
          setCurrentPin(Array(PIN_LENGTH).fill(''));
          setNewPin(Array(PIN_LENGTH).fill(''));
          setConfirmPin(Array(PIN_LENGTH).fill(''));
          setStep('current');
        } else {
          setConfirmPin(Array(PIN_LENGTH).fill(''));
        }
      } finally {
        setIsVerifying(false);
      }
    }
  };

  const getPinArray = () => {
    if (step === 'current') return currentPin;
    if (step === 'new') return newPin;
    return confirmPin;
  };

  const getSetPinArray = () => {
    if (step === 'current') return setCurrentPin;
    if (step === 'new') return setNewPin;
    return setConfirmPin;
  };

  const getTitle = () => {
    if (step === 'current') return 'Enter Current PIN';
    if (step === 'new') return 'Enter New PIN';
    if (step === 'confirm') return 'Confirm New PIN';
    return 'PIN Changed!';
  };

  const getDescription = () => {
    if (step === 'current') return 'Enter your current 6-digit PIN to continue';
    if (step === 'new') return 'Choose a new 6-digit PIN';
    if (step === 'confirm') return 'Re-enter your new PIN to confirm';
    return 'Your PIN has been updated successfully';
  };

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1689005047173-b43ff68072ed?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-background/75" />
      <div className="relative z-10 min-h-screen">
        <div className="bg-card border-b border-border px-4 py-4">
          <div className="max-w-lg mx-auto flex items-center gap-4">
            <button onClick={() => navigate(-1)} className="p-2 hover:bg-accent rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1>Change PIN</h1>
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-12">
          {step !== 'success' ? (
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="space-y-8"
            >
              <div className="flex justify-center">
                <div className="w-20 h-20 bg-gradient-to-br from-primary to-primary/60 rounded-2xl flex items-center justify-center">
                  <Lock className="w-10 h-10 text-white" />
                </div>
              </div>

              <div className="text-center space-y-2">
                <h2 className="font-bold text-2xl">{getTitle()}</h2>
                <p className="text-sm text-muted-foreground">{getDescription()}</p>
              </div>

              <div className="flex justify-center gap-2">
                {getPinArray().map((digit, index) => (
                  <input
                    key={index}
                    id={`pin-${step}-${index}`}
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handlePinChange(index, e.target.value, getPinArray(), getSetPinArray())}
                    disabled={isVerifying}
                    className="w-12 h-16 bg-card border-2 border-border rounded-xl text-center text-xl font-bold focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all disabled:opacity-50"
                    autoFocus={index === 0}
                  />
                ))}
              </div>

              <div className="flex justify-center">
                <button
                  onClick={() => setShowPin(!showPin)}
                  className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPin ? <><EyeOff className="w-4 h-4" />Hide PIN</> : <><Eye className="w-4 h-4" />Show PIN</>}
                </button>
              </div>

              <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 mt-8">
                <p className="text-xs text-muted-foreground">
                  <strong className="text-primary">Security Tip:</strong> Choose a PIN that's easy
                  for you to remember but hard for others to guess. Avoid obvious combinations like
                  123456 or your birth year.
                </p>
              </div>

              {isVerifying && (
                <div className="text-center text-sm text-muted-foreground">Verifying...</div>
              )}
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5 }}
              className="text-center space-y-6"
            >
              <div className="w-24 h-24 bg-green-500/20 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle className="w-12 h-12 text-green-500" />
              </div>
              <div className="space-y-2">
                <h2 className="font-bold text-2xl">PIN Changed Successfully!</h2>
                <p className="text-sm text-muted-foreground">
                  Your PIN has been updated. Use your new PIN for future transactions.
                </p>
              </div>
              <button
                onClick={() => navigate('/settings')}
                className="w-full py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors font-medium mt-8"
              >
                Back to Settings
              </button>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
