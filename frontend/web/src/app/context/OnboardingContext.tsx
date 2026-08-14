import { createContext, useContext, useState, ReactNode } from "react";

interface OnboardingData {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  username: string;
  phoneNumber: string;
  pin: string;
}

interface OnboardingContextType {
  data: OnboardingData;
  updateData: (key: keyof OnboardingData, value: any) => void;
  progress: number;
  setProgress: (progress: number) => void;
  isOnboardingComplete: boolean;
  completeOnboarding: () => void;
}

const OnboardingContext = createContext<OnboardingContextType | undefined>(
  undefined,
);

const STORAGE_KEY = "zedi_onboarding_complete";

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<OnboardingData>({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    username: "",
    phoneNumber: "",
    pin: "",
  });

  const [progress, setProgress] = useState(0);
  const [isOnboardingComplete, setIsOnboardingComplete] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const updateData = (key: keyof OnboardingData, value: any) => {
    setData((prev) => ({ ...prev, [key]: value }));
  };

  const completeOnboarding = () => {
    try {
      localStorage.setItem(STORAGE_KEY, "true");
    } catch {
      // ignore
    }
    setIsOnboardingComplete(true);
  };

  return (
    <OnboardingContext.Provider
      value={{
        data,
        updateData,
        progress,
        setProgress,
        isOnboardingComplete,
        completeOnboarding,
      }}
    >
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding() {
  const context = useContext(OnboardingContext);
  if (context === undefined) {
    throw new Error("useOnboarding must be used within OnboardingProvider");
  }
  return context;
}
