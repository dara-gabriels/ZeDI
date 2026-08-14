import { RouterProvider } from 'react-router';
import { router } from './routes';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { KYCProvider } from './context/KYCContext';
import { OnboardingProvider } from './context/OnboardingContext';
import { WalletProvider } from './context/WalletContext';
import { Toaster } from './components/ui/sonner';

function AppRoutes() {
  const { isInitialising } = useAuth();

  if (isInitialising) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return <RouterProvider router={router} />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <WalletProvider>
          <KYCProvider>
            <OnboardingProvider>
              <AppRoutes />
              <Toaster position="top-center" richColors />
            </OnboardingProvider>
          </KYCProvider>
        </WalletProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
