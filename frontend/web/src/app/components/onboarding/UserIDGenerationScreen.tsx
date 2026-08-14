import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, Check, User, Loader, AlertCircle } from 'lucide-react';
import { useOnboarding } from '../../context/OnboardingContext';
import { useKYC } from '../../context/KYCContext';
import { toast } from 'sonner';

export function UserIDGenerationScreen() {
  const navigate = useNavigate();
  const { data, updateData } = useOnboarding();
  const { kycData, updateKYCData } = useKYC();
  const [userId, setUserId] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
  const [hasChecked, setHasChecked] = useState(false);

  // Auto-generate user ID from full name
  useEffect(() => {
    if (data.fullName || kycData.nin) {
      const name = data.fullName || 'user';
      const generated = name
        .toLowerCase()
        .replace(/\s+/g, '')
        .slice(0, 15) + Math.floor(Math.random() * 1000);
      setUserId(generated);
    }
  }, [data.fullName, kycData.nin]);

  const checkAvailability = async () => {
    if (!userId || userId.length < 3) {
      toast.error('User ID must be at least 3 characters');
      return;
    }

    setIsChecking(true);
    setHasChecked(false);

    // Simulate API call to check availability
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Mock: randomly decide if available (in real app, check against database)
    const available = Math.random() > 0.3; // 70% chance available
    setIsAvailable(available);
    setHasChecked(true);
    setIsChecking(false);

    if (available) {
      toast.success('User ID is available!');
    } else {
      toast.error('User ID is taken. Try another one.');
    }
  };

  const handleContinue = () => {
    if (!isAvailable) {
      toast.error('Please choose an available User ID');
      return;
    }

    updateKYCData('userId', userId);
    navigate('/onboarding/identity');
  };

  return (
    <div
      className="min-h-screen bg-background flex flex-col relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1635776062127-d379bfcba9f8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-background/75"></div>
      <div className="relative z-10 min-h-screen flex flex-col">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2 hover:bg-accent rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1>Create User ID</h1>
        </div>
      </div>

      <div className="flex-1 max-w-lg mx-auto w-full px-4 py-8">
        <div className="space-y-6">
          {/* Icon */}
          <div className="w-16 h-16 bg-gradient-to-br from-primary to-primary/60 rounded-2xl flex items-center justify-center mx-auto">
            <User className="w-8 h-8 text-white" />
          </div>

          {/* Title */}
          <div className="text-center space-y-2">
            <h2 className="font-bold text-xl">Choose Your User ID</h2>
            <p className="text-sm text-muted-foreground">
              This will be your unique identifier on ZeDI. You can use it for receiving payments and connecting with others.
            </p>
          </div>

          {/* User ID Input */}
          <div className="space-y-3">
            <label className="text-sm font-medium">User ID / Handle</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <span className="text-muted-foreground">@</span>
              </div>
              <input
                type="text"
                value={userId}
                onChange={(e) => {
                  const val = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '');
                  setUserId(val);
                  setHasChecked(false);
                  setIsAvailable(null);
                }}
                placeholder="yourusername"
                className="w-full pl-8 pr-12 py-3 bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20"
                maxLength={20}
              />
              {hasChecked && (
                <div className="absolute inset-y-0 right-0 pr-4 flex items-center">
                  {isAvailable ? (
                    <Check className="w-5 h-5 text-green-500" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-red-500" />
                  )}
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Use only lowercase letters, numbers, and underscores. 3-20 characters.
            </p>
          </div>

          {/* Check Availability Button */}
          <button
            onClick={checkAvailability}
            disabled={isChecking || userId.length < 3}
            className="w-full flex items-center justify-center gap-2 py-3 bg-secondary hover:bg-secondary/80 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            {isChecking ? (
              <>
                <Loader className="w-5 h-5 animate-spin" />
                Checking...
              </>
            ) : (
              'Check Availability'
            )}
          </button>

          {/* Availability Status */}
          {hasChecked && (
            <div
              className={`p-4 rounded-xl border ${
                isAvailable
                  ? 'bg-green-500/10 border-green-500/20'
                  : 'bg-red-500/10 border-red-500/20'
              }`}
            >
              <div className="flex items-center gap-3">
                {isAvailable ? (
                  <>
                    <Check className="w-5 h-5 text-green-500" />
                    <div>
                      <p className="font-medium text-green-500">Available!</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        @{userId} is ready to use
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-5 h-5 text-red-500" />
                    <div>
                      <p className="font-medium text-red-500">Not Available</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Try a different user ID
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Continue Button */}
      <div className="max-w-lg mx-auto w-full px-4 py-6 border-t border-border bg-card">
        <button
          onClick={handleContinue}
          disabled={!isAvailable}
          className="w-full py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
        >
          Continue
        </button>
      </div>
      </div>
    </div>
  );
}
