import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  ShieldCheck,
  Eye,
  EyeOff,
  Check,
  MapPin,
  CreditCard,
  User,
  Calendar,
  Phone,
  Mail,
  Building,
} from 'lucide-react';
import { useKYC } from '../../context/KYCContext';
import { useAuth } from '../../context/AuthContext';

export function VerificationDetailsScreen() {
  const navigate = useNavigate();
  const { kycData, kycLevel } = useKYC();
  const { user } = useAuth();
  const [showNIN, setShowNIN] = useState(false);
  const [showBVN, setShowBVN] = useState(false);

  const maskString = (str: string, visibleChars = 4) => {
    if (!str) return '••••••••••';
    const masked = '•'.repeat(Math.max(0, str.length - visibleChars));
    return masked + str.slice(-visibleChars);
  };

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1745469127426-546923547a1a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm pointer-events-none"></div>
      <div className="relative z-10 min-h-screen">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2 hover:bg-accent rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1>Verification Details</h1>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
        {/* Verification Level Summary */}
        <div className="bg-gradient-to-br from-primary to-primary/60 rounded-2xl p-6 text-white">
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck className="w-6 h-6" />
            <h3 className="font-bold">Verification Status</h3>
          </div>
          <p className="text-2xl font-bold mb-1">Level {kycLevel}</p>
          <p className="text-sm opacity-90">
            {kycLevel >= 3
              ? 'Fully Verified'
              : kycLevel >= 2
              ? 'Identity Verified'
              : kycLevel >= 1
              ? 'Basic Account'
              : 'Unverified'}
          </p>
        </div>

        {/* Personal Information */}
        <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
          <h3 className="flex items-center gap-2 font-bold">
            <User className="w-5 h-5" />
            Personal Information
          </h3>

          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-secondary rounded-xl">
              <div className="flex items-center gap-3">
                <User className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Full Name</p>
                  <p className="text-sm font-medium">{user?.fullName || 'Not provided'}</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between p-3 bg-secondary rounded-xl">
              <div className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Email</p>
                  <p className="text-sm font-medium">{user?.email || kycData.email}</p>
                </div>
              </div>
              {kycData.emailVerified && <Check className="w-5 h-5 text-green-500" />}
            </div>

            <div className="flex items-center justify-between p-3 bg-secondary rounded-xl">
              <div className="flex items-center gap-3">
                <Phone className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Phone Number</p>
                  <p className="text-sm font-medium">
                    {user?.phoneNumber || kycData.phoneNumber}
                  </p>
                </div>
              </div>
              {kycData.phoneVerified && <Check className="w-5 h-5 text-green-500" />}
            </div>

            {kycData.dateOfBirth && (
              <div className="flex items-center justify-between p-3 bg-secondary rounded-xl">
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">Date of Birth</p>
                    <p className="text-sm font-medium">{kycData.dateOfBirth}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* NIN Details */}
        {kycData.nin && (
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <h3 className="flex items-center gap-2 font-bold">
              <CreditCard className="w-5 h-5" />
              National Identity Number (NIN)
            </h3>

            <div className="flex items-center justify-between p-4 bg-secondary rounded-xl">
              <div className="flex-1">
                <p className="text-xs text-muted-foreground mb-1">NIN</p>
                <p className="text-lg font-mono font-semibold">
                  {showNIN ? kycData.nin : maskString(kycData.nin, 4)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowNIN(!showNIN)}
                  className="p-2 hover:bg-accent rounded-lg transition-colors"
                >
                  {showNIN ? (
                    <EyeOff className="w-5 h-5 text-muted-foreground" />
                  ) : (
                    <Eye className="w-5 h-5 text-muted-foreground" />
                  )}
                </button>
                {kycData.ninVerified && <Check className="w-5 h-5 text-green-500" />}
              </div>
            </div>

            {kycData.ninVerified && (
              <div className="flex items-center gap-2 text-xs text-green-500">
                <Check className="w-4 h-4" />
                Verified on {new Date().toLocaleDateString()}
              </div>
            )}
          </div>
        )}

        {/* BVN Details */}
        {kycLevel >= 3 && kycData.bvn && (
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <h3 className="flex items-center gap-2 font-bold">
              <Building className="w-5 h-5" />
              Bank Verification Number (BVN)
            </h3>

            <div className="flex items-center justify-between p-4 bg-secondary rounded-xl">
              <div className="flex-1">
                <p className="text-xs text-muted-foreground mb-1">BVN</p>
                <p className="text-lg font-mono font-semibold">
                  {showBVN ? kycData.bvn : maskString(kycData.bvn, 4)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowBVN(!showBVN)}
                  className="p-2 hover:bg-accent rounded-lg transition-colors"
                >
                  {showBVN ? (
                    <EyeOff className="w-5 h-5 text-muted-foreground" />
                  ) : (
                    <Eye className="w-5 h-5 text-muted-foreground" />
                  )}
                </button>
                {kycData.bvnVerified && <Check className="w-5 h-5 text-green-500" />}
              </div>
            </div>

            {kycData.bvnVerified && (
              <div className="flex items-center gap-2 text-xs text-green-500">
                <Check className="w-4 h-4" />
                Verified on {new Date().toLocaleDateString()}
              </div>
            )}
          </div>
        )}

        {/* Address Details */}
        {kycLevel >= 2 && kycData.residentialAddress && (
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <h3 className="flex items-center gap-2 font-bold">
              <MapPin className="w-5 h-5" />
              Residential Address
            </h3>

            <div className="p-4 bg-secondary rounded-xl space-y-2">
              <p className="text-sm font-medium">{kycData.residentialAddress}</p>
              <p className="text-sm text-muted-foreground">
                {kycData.city}, {kycData.state} {kycData.postalCode}
              </p>
            </div>

            {kycData.addressVerified && (
              <div className="flex items-center gap-2 text-xs text-green-500">
                <Check className="w-4 h-4" />
                Address verified
              </div>
            )}
          </div>
        )}

        {/* Next of Kin */}
        {kycData.nextOfKinName && (
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <h3 className="flex items-center gap-2 font-bold">
              <User className="w-5 h-5" />
              Next of Kin
            </h3>

            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-secondary rounded-xl">
                <div>
                  <p className="text-xs text-muted-foreground">Name</p>
                  <p className="text-sm font-medium">{kycData.nextOfKinName}</p>
                </div>
              </div>
              <div className="flex items-center justify-between p-3 bg-secondary rounded-xl">
                <div>
                  <p className="text-xs text-muted-foreground">Phone Number</p>
                  <p className="text-sm font-medium">{kycData.nextOfKinPhone}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Government ID */}
        {kycLevel >= 3 && kycData.governmentIdType && (
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <h3 className="flex items-center gap-2 font-bold">
              <CreditCard className="w-5 h-5" />
              Government ID
            </h3>

            <div className="space-y-3">
              <div className="p-3 bg-secondary rounded-xl">
                <p className="text-xs text-muted-foreground">ID Type</p>
                <p className="text-sm font-medium capitalize">
                  {kycData.governmentIdType.replace(/_/g, ' ')}
                </p>
              </div>
              {kycData.governmentIdNumber && (
                <div className="p-3 bg-secondary rounded-xl">
                  <p className="text-xs text-muted-foreground">ID Number</p>
                  <p className="text-sm font-mono font-medium">{kycData.governmentIdNumber}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Security Notice */}
        <div className="bg-primary/10 border border-primary/20 rounded-xl p-4">
          <p className="text-xs text-muted-foreground">
            <strong>Privacy & Security:</strong> Your verification details are encrypted and
            securely stored. ZeDI will never share your personal information without your consent.
          </p>
        </div>
      </div>
      </div>
    </div>
  );
}
