import { createContext, useContext, useState, ReactNode, useEffect, useCallback } from 'react';
import { apiGetKycStatus, getAccessToken } from '../../lib/api';

export type KYCLevel = 0 | 1 | 2 | 3;

// Legacy display-only bag — real data lives in the backend; these are UI stubs
// used by profile/onboarding screens that haven't been migrated to direct API calls yet.
export interface KYCData {
  email: string;
  phoneNumber: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  nin: string;
  ninVerified: boolean;
  residentialAddress: string;
  city: string;
  state: string;
  postalCode: string;
  addressVerified: boolean;
  dateOfBirth: string;
  nextOfKinName: string;
  nextOfKinPhone: string;
  userId: string;
  bvn: string;
  bvnVerified: boolean;
  governmentIdType: string;
  governmentIdNumber: string;
  governmentIdImage: string;
  facialVerificationCompleted: boolean;
  faceImageUrl: string;
  occupation: string;
  sourceOfFunds: string;
  proofOfIncome: string;
  businessDocuments: string[];
  amlCheckCompleted: boolean;
}

const EMPTY_KYC_DATA: KYCData = {
  email: '', phoneNumber: '', emailVerified: false, phoneVerified: false,
  nin: '', ninVerified: false, residentialAddress: '', city: '', state: '',
  postalCode: '', addressVerified: false, dateOfBirth: '', nextOfKinName: '',
  nextOfKinPhone: '', userId: '', bvn: '', bvnVerified: false,
  governmentIdType: '', governmentIdNumber: '', governmentIdImage: '',
  facialVerificationCompleted: false, faceImageUrl: '', occupation: '',
  sourceOfFunds: '', proofOfIncome: '', businessDocuments: [],
  amlCheckCompleted: false,
};

interface KYCContextType {
  kycLevel: KYCLevel;
  dailyLimitKobo: string;
  kycData: KYCData;
  updateKYCData: (key: keyof KYCData, value: unknown) => void;
  upgradeToLevel: (level: KYCLevel) => void;
  refreshKycStatus: () => Promise<void>;
  getKYCLevelName: () => string;
  getKYCLevelDescription: () => string;
  getTransactionLimit: () => number;
  canAccessFeature: (feature: string) => boolean;
}

const KYCContext = createContext<KYCContextType | undefined>(undefined);

export function KYCProvider({ children }: { children: ReactNode }) {
  const [kycLevel, setKycLevel] = useState<KYCLevel>(0);
  const [dailyLimitKobo, setDailyLimitKobo] = useState('0');
  const [kycData, setKycData] = useState<KYCData>(EMPTY_KYC_DATA);

  const refreshKycStatus = useCallback(async () => {
    if (!getAccessToken()) return;
    try {
      const status = await apiGetKycStatus();
      setKycLevel(Math.min(status.kycLevel, 3) as KYCLevel);
      setDailyLimitKobo(status.dailyLimitKobo);

      // Reflect verified checks into the legacy kycData bag so profile screens render correctly
      const checkMap = new Map(status.checks.map((c) => [c.type, c.status]));
      setKycData((prev) => ({
        ...prev,
        ninVerified: checkMap.get('NIN') === 'VERIFIED',
        bvnVerified: checkMap.get('BVN') === 'VERIFIED',
        addressVerified: status.kycLevel >= 2,
        facialVerificationCompleted: checkMap.get('LIVENESS') === 'VERIFIED',
      }));
    } catch {
      // not authenticated yet
    }
  }, []);

  useEffect(() => {
    refreshKycStatus();
  }, [refreshKycStatus]);

  const upgradeToLevel = (level: KYCLevel) => setKycLevel(level);

  const updateKYCData = (key: keyof KYCData, value: unknown) => {
    setKycData((prev) => ({ ...prev, [key]: value }));
  };

  const getKYCLevelName = (): string => {
    switch (kycLevel) {
      case 0: return 'Unverified';
      case 1: return 'Basic Account';
      case 2: return 'Verified Identity';
      case 3: return 'Full KYC';
      default: return 'Unknown';
    }
  };

  const getKYCLevelDescription = (): string => {
    switch (kycLevel) {
      case 0: return 'Complete verification to unlock features';
      case 1: return 'Limited transactions, basic features';
      case 2: return 'Increased limits, bill payments, Tree spending';
      case 3: return 'Full wallet functionality, high limits';
      default: return '';
    }
  };

  const getTransactionLimit = (): number => {
    switch (kycLevel) {
      case 0: return 0;
      case 1: return 50_000;
      case 2: return 500_000;
      case 3: return 5_000_000;
      default: return 0;
    }
  };

  const canAccessFeature = (feature: string): boolean => {
    switch (feature) {
      case 'wallet': return kycLevel >= 1;
      case 'basic_spend': return kycLevel >= 1;
      case 'bill_payments': return kycLevel >= 2;
      case 'tree_spending': return kycLevel >= 2;
      case 'high_transactions': return kycLevel >= 3;
      case 'advanced_services': return kycLevel >= 3;
      default: return false;
    }
  };

  return (
    <KYCContext.Provider value={{
      kycLevel,
      dailyLimitKobo,
      kycData,
      updateKYCData,
      upgradeToLevel,
      refreshKycStatus,
      getKYCLevelName,
      getKYCLevelDescription,
      getTransactionLimit,
      canAccessFeature,
    }}>
      {children}
    </KYCContext.Provider>
  );
}

export function useKYC() {
  const context = useContext(KYCContext);
  if (context === undefined) {
    throw new Error('useKYC must be used within KYCProvider');
  }
  return context;
}
