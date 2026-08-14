import { createBrowserRouter } from "react-router";
import { Layout } from "./components/Layout";
import { Home } from "./components/Home";
import { Expenses } from "./components/Expenses";
import { Activity } from "./components/Activity";
import { Plans } from "./components/Plans";
import { Profile } from "./components/Profile";
import { ExpenseDetail } from "./components/ExpenseDetail";
import { Wallet } from "./components/Wallet";
import { Settings } from "./components/Settings";
import { SplashScreen } from "./components/onboarding/SplashScreen";
import { WelcomeScreen } from "./components/onboarding/WelcomeScreen";
import { SignUpBasicScreen } from "./components/onboarding/SignUpBasicScreen";
import { OTPScreen } from "./components/onboarding/OTPScreen";
import { CreatePINScreen } from "./components/onboarding/CreatePINScreen";
import { OnboardingSuccessScreen } from "./components/onboarding/OnboardingSuccessScreen";
import { LoginScreen } from "./components/auth/LoginScreen";
import { ForgotPasswordScreen } from "./components/auth/ForgotPasswordScreen";
import { ConnectionTypesScreen } from "./components/profile/ConnectionTypesScreen";
import { SocialLinksScreen } from "./components/profile/SocialLinksScreen";
import { VerificationDetailsScreen } from "./components/profile/VerificationDetailsScreen";
import { EditProfileScreen } from "./components/profile/EditProfileScreen";
import { ChangePINScreen } from './components/settings/ChangePINScreen';
import { DeviceBindingScreen } from './components/settings/DeviceBindingScreen';
import { SessionsScreen } from './components/settings/SessionsScreen';
import { KYCLevelUpScreen } from "./components/kyc/KYCLevelUpScreen";
import { UpgradeLevel3Screen } from "./components/kyc/UpgradeLevel3Screen";
import { NotificationsScreen } from "./components/notifications/NotificationsScreen";
import { HelpSupportScreen } from "./components/support/HelpSupportScreen";
import { ContactSupportScreen } from "./components/support/ContactSupportScreen";
import { AboutScreen } from "./components/support/AboutScreen";

export const router = createBrowserRouter([
  {
    path: "splash",
    Component: SplashScreen,
  },
  {
    path: "login",
    Component: LoginScreen,
  },
  {
    path: "forgot-password",
    Component: ForgotPasswordScreen,
  },
  {
    path: "onboarding",
    children: [
      { path: "welcome", Component: WelcomeScreen },
      { path: "signup", Component: SignUpBasicScreen },
      { path: "otp", Component: OTPScreen },
      { path: "create-pin", Component: CreatePINScreen },
      { path: "success", Component: OnboardingSuccessScreen },
    ],
  },
  {
    path: "/",
    Component: Layout,
    children: [
      { index: true, Component: Home },
      { path: "expenses", Component: Expenses },
      { path: "expenses/:id", Component: ExpenseDetail },
      { path: "activity", Component: Activity },
      { path: "plans", Component: Plans },
      { path: "profile", Component: Profile },
      { path: "profile/edit", Component: EditProfileScreen },
      { path: "profile/connections", Component: ConnectionTypesScreen },
      { path: "profile/social-links", Component: SocialLinksScreen },
      { path: "profile/verification", Component: VerificationDetailsScreen },
      { path: "upgrade-level-3", Component: UpgradeLevel3Screen },
      { path: "kyc/level-up", Component: KYCLevelUpScreen },
      { path: "wallet", Component: Wallet },
      { path: "settings", Component: Settings },
      { path: "settings/change-pin", Component: ChangePINScreen },
      { path: "settings/device-binding", Component: DeviceBindingScreen },
      { path: "settings/sessions", Component: SessionsScreen },
      { path: "notifications", Component: NotificationsScreen },
      { path: "help-support", Component: HelpSupportScreen },
      { path: "contact-support", Component: ContactSupportScreen },
      { path: "about", Component: AboutScreen },
    ],
  },
]);
