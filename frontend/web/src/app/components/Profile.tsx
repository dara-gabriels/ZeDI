import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  User,
  Mail,
  ShieldCheck,
  ChevronRight,
  Award,
  Users,
  Link as LinkIcon,
  TrendingUp,
  Edit,
  Check,
  Settings as SettingsIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useKYC } from '../context/KYCContext';
import { toast } from 'sonner';

export function Profile() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { kycLevel, kycData, getKYCLevelName, getKYCLevelDescription, getTransactionLimit } = useKYC();
  const [showEmailVerification, setShowEmailVerification] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const getLevelColor = () => {
    switch (kycLevel) {
      case 0: return '#6B7280';
      case 1: return '#4783EF';
      case 2: return '#8523EC';
      case 3: return '#093BE7';
      case 4: return '#10B981';
      default: return '#4783EF';
    }
  };

  const handleSendVerificationEmail = () => {
    toast.success('Verification email sent! Check your inbox.');
    setShowEmailVerification(true);
  };

  const handleVerifyEmail = () => {
    if (verificationCode.length === 6) {
      toast.success('Email verified successfully!');
      setShowEmailVerification(false);
    } else {
      toast.error('Please enter a valid 6-digit code');
    }
  };

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1636990649778-fd699d27c875?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm pointer-events-none"></div>
      <div className="relative z-10 min-h-screen">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate(-1)}
              className="p-2 hover:bg-accent rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1>Profile</h1>
          </div>
          <button
            onClick={() => navigate('/settings')}
            className="p-2 hover:bg-accent rounded-lg transition-colors"
          >
            <SettingsIcon className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
        {/* User Info Card */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-gradient-to-br from-primary to-primary/60 rounded-full flex items-center justify-center">
                <User className="w-8 h-8 text-white" />
              </div>
              <div>
                <h2 className="font-bold text-lg">{user?.fullName || 'User'}</h2>
                <p className="text-sm text-muted-foreground">
                  @{kycData.userId || 'userhandle'}
                </p>
              </div>
            </div>
            <button
              onClick={() => navigate('/profile/edit')}
              className="p-2 hover:bg-secondary rounded-lg transition-colors"
            >
              <Edit className="w-5 h-5" />
            </button>
          </div>

          {/* Email Verification */}
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-secondary rounded-xl">
              <div className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">{user?.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {kycData.emailVerified ? 'Verified' : 'Not verified'}
                  </p>
                </div>
              </div>
              {kycData.emailVerified ? (
                <Check className="w-5 h-5 text-green-500" />
              ) : (
                <button
                  onClick={handleSendVerificationEmail}
                  className="text-xs px-3 py-1.5 bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors font-medium"
                >
                  Verify
                </button>
              )}
            </div>

            {/* Email Verification Input */}
            {showEmailVerification && !kycData.emailVerified && (
              <div className="p-4 bg-primary/10 border border-primary/20 rounded-xl">
                <p className="text-sm mb-3">Enter the 6-digit code sent to your email</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={verificationCode}
                    onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    maxLength={6}
                    className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-center text-lg font-mono"
                  />
                  <button
                    onClick={handleVerifyEmail}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors font-medium"
                  >
                    Verify
                  </button>
                </div>
              </div>
            )}

            {/* Phone Number */}
            <div className="flex items-center justify-between p-3 bg-secondary rounded-xl">
              <div className="flex items-center gap-3">
                <div className="w-5 h-5 flex items-center justify-center">
                  <span className="text-sm">📱</span>
                </div>
                <div>
                  <p className="text-sm font-medium">{user?.phoneNumber || kycData.phoneNumber}</p>
                  <p className="text-xs text-muted-foreground">Verified</p>
                </div>
              </div>
              <Check className="w-5 h-5 text-green-500" />
            </div>
          </div>
        </div>

        {/* KYC Verification Level */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="flex items-center gap-2 mb-4">
            <Award className="w-5 h-5" />
            Verification Level
          </h3>

          <div className="bg-secondary rounded-xl p-4 mb-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h4 className="font-semibold">{getKYCLevelName()}</h4>
                  <div
                    className="px-2 py-0.5 rounded-full text-xs font-medium"
                    style={{ backgroundColor: `${getLevelColor()}20`, color: getLevelColor() }}
                  >
                    Level {kycLevel}
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">{getKYCLevelDescription()}</p>
              </div>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-border">
              <span className="text-sm text-muted-foreground">Transaction Limit</span>
              <span className="font-mono font-semibold text-primary">
                {formatCurrency(getTransactionLimit())}
              </span>
            </div>
          </div>

          {kycLevel < 3 && (
            <button
              onClick={() => navigate('/upgrade-level-3')}
              className="w-full flex items-center justify-between p-4 bg-primary/10 border border-primary/20 text-primary rounded-xl hover:bg-primary/20 transition-colors"
            >
              <div className="flex items-center gap-3">
                <TrendingUp className="w-5 h-5" />
                <span className="font-medium">Upgrade to Level {kycLevel + 1}</span>
              </div>
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Tree & Connections (Level 3+) */}
        {kycLevel >= 3 && (
          <div className="bg-card border border-border rounded-2xl p-6">
            <h3 className="flex items-center gap-2 mb-4">
              <Users className="w-5 h-5" />
              Tree & Connections
            </h3>

            <div className="space-y-2">
              <button
                onClick={() => navigate('/profile/connections')}
                className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span>Manage Connections</span>
                  <span className="text-xs text-muted-foreground">(Family, Parents, etc.)</span>
                </div>
                <ChevronRight className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>
          </div>
        )}

        {/* Social Links */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="flex items-center gap-2 mb-4">
            <LinkIcon className="w-5 h-5" />
            Social Links
            <span className="text-xs text-muted-foreground">(Optional)</span>
          </h3>

          <button
            onClick={() => navigate('/profile/social-links')}
            className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
          >
            <div className="flex items-center gap-3">
              <span>Manage Social Links</span>
              <span className="text-xs text-muted-foreground">(For social credit)</span>
            </div>
            <ChevronRight className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        {/* Verification Details */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="flex items-center gap-2 mb-4">
            <ShieldCheck className="w-5 h-5" />
            Verification Details
          </h3>

          <button
            onClick={() => navigate('/profile/verification')}
            className="w-full flex items-center justify-between p-4 bg-primary/10 border border-primary/20 rounded-xl hover:bg-primary/20 transition-colors"
          >
            <div className="text-left">
              <p className="text-sm font-medium text-primary">View Full Verification Details</p>
              <p className="text-xs text-muted-foreground mt-1">
                See your NIN, BVN, Address, and all verified information
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-primary" />
          </button>

          {/* Quick Summary */}
          <div className="mt-3 space-y-2">
            {kycData.ninVerified && (
              <div className="flex items-center justify-between px-4 py-2 bg-secondary rounded-lg">
                <span className="text-xs text-muted-foreground">NIN</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono">***{kycData.nin?.slice(-4)}</span>
                  <Check className="w-3 h-3 text-green-500" />
                </div>
              </div>
            )}
            {kycData.addressVerified && (
              <div className="flex items-center justify-between px-4 py-2 bg-secondary rounded-lg">
                <span className="text-xs text-muted-foreground">Address</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs">{kycData.city}, {kycData.state}</span>
                  <Check className="w-3 h-3 text-green-500" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
