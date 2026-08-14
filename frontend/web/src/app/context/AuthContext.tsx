import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  apiLogin,
  apiLoginOtpVerify,
  apiLogout,
  apiGetMe,
  apiRefresh,
  apiSignup,
  apiBiometricStatus,
  apiBiometricRegisterOptions,
  apiBiometricRegisterVerify,
  apiBiometricLoginOptions,
  apiBiometricLoginVerify,
  apiBiometricDisable,
  setAccessToken,
  ApiError,
} from '../../lib/api';
import { getDeviceId, getFingerprint, getPlatform } from '../../lib/device';
import { base64UrlToArrayBuffer, arrayBufferToBase64Url, stringToArrayBuffer } from '../../lib/base64';

interface User {
  email: string;
  fullName: string;
  phoneNumber: string;
  kycLevel: number;
}

export type LoginResult =
  | { success: true; requiresOtp: false }
  | { success: false; requiresOtp: false; error?: string }
  | { success: false; requiresOtp: true };

interface AuthContextType {
  isAuthenticated: boolean;
  isInitialising: boolean;
  user: User | null;
  pendingOtpEmail: string | null;
  login: (email: string, password: string) => Promise<LoginResult>;
  verifyLoginOtp: (code: string) => Promise<boolean>;
  loginWithFingerprint: () => Promise<boolean>;
  signUp: (email: string, password: string, fullName: string, phoneNumber: string) => Promise<boolean>;
  logout: () => Promise<void>;
  hasFingerprintEnabled: boolean;
  enableFingerprint: () => Promise<boolean>;
  disableFingerprint: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const FINGERPRINT_STORAGE_KEY = 'zedi_fingerprint_enabled';

function getStoredFingerprintEnabled() {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(FINGERPRINT_STORAGE_KEY) === 'true';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [pendingOtpEmail, setPendingOtpEmail] = useState<string | null>(null);
  const [isInitialising, setIsInitialising] = useState(true);

  const isAuthenticated = user !== null;

  const [hasFingerprintEnabled, setHasFingerprintEnabled] = useState(getStoredFingerprintEnabled);

  // Check biometric status on mount
  useEffect(() => {
    if (isAuthenticated) {
      apiBiometricStatus()
        .then((status) => {
          setHasFingerprintEnabled(status.enabled);
          if (status.enabled) {
            localStorage.setItem(FINGERPRINT_STORAGE_KEY, 'true');
          } else {
            localStorage.removeItem(FINGERPRINT_STORAGE_KEY);
          }
        })
        .catch(() => setHasFingerprintEnabled(false));
    }
  }, [isAuthenticated]);

  // On mount: try to restore session using the HttpOnly refresh cookie
  useEffect(() => {
    apiRefresh()
      .then(async (res) => {
        setAccessToken(res.accessToken);
        const me = await apiGetMe();
        setUser({ email: me.email, fullName: `${me.firstName} ${me.lastName}`, phoneNumber: me.phone, kycLevel: me.kycLevel });
      })
      .catch(() => { /* no valid session — stay logged out */ })
      .finally(() => setIsInitialising(false));
  }, []);

  // ── Real API login ────────────────────────────────────────────────────────
  const login = async (email: string, password: string): Promise<LoginResult> => {
    try {
      const res = await apiLogin({
        email,
        password,
        deviceId: getDeviceId(),
        fingerprint: getFingerprint(),
        platform: getPlatform(),
      });

      if (res.requiresOtp) {
        setPendingOtpEmail(email);
        return { success: false, requiresOtp: true };
      }

      if (!res.accessToken) {
        return { success: false, requiresOtp: false, error: 'No access token received.' };
      }

      setAccessToken(res.accessToken);
      const me = await apiGetMe();
      setUser({ email: me.email, fullName: `${me.firstName} ${me.lastName}`, phoneNumber: me.phone, kycLevel: me.kycLevel });
      return { success: true, requiresOtp: false };
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        return { success: false, requiresOtp: false, error: 'Invalid email or password.' };
      }
      return { success: false, requiresOtp: false, error: 'An error occurred. Please try again.' };
    }
  };

  // ── OTP step-up after login ───────────────────────────────────────────────
  const verifyLoginOtp = async (code: string): Promise<boolean> => {
    if (!pendingOtpEmail) return false;
    try {
      const res = await apiLoginOtpVerify({
        email: pendingOtpEmail,
        code,
        deviceId: getDeviceId(),
        fingerprint: getFingerprint(),
        platform: getPlatform(),
      });
      setAccessToken(res.accessToken);
      const me = await apiGetMe();
      setUser({ email: me.email, fullName: `${me.firstName} ${me.lastName}`, phoneNumber: me.phone, kycLevel: me.kycLevel });
      setPendingOtpEmail(null);
      return true;
    } catch {
      return false;
    }
  };

  // ── Logout ────────────────────────────────────────────────────────────────
  const logout = async () => {
    try { await apiLogout(); } catch { /* ignore — clear local state regardless */ }
    setAccessToken(null);
    setUser(null);
  };

  // ── Biometric via WebAuthn ────
  const loginWithFingerprint = async (): Promise<boolean> => {
    if (!hasFingerprintEnabled && !getStoredFingerprintEnabled()) return false;
    if (typeof window === 'undefined' || !window.PublicKeyCredential) return false;

    try {
      // Get authentication options from server
      const options = await apiBiometricLoginOptions(getDeviceId());

      // Call WebAuthn API
      const credential = await navigator.credentials.get({
        publicKey: {
          ...options,
          challenge: base64UrlToArrayBuffer(options.challenge as string),
          allowCredentials: options.allowCredentials?.map((cred: { id: string; type: string; transports?: string[] }) => ({
            ...cred,
            id: base64UrlToArrayBuffer(cred.id),
          })),
        },
      }) as PublicKeyCredential | null;

      if (!credential) return false;

      // Prepare credential for server verification
      const response = credential.response as AuthenticatorAssertionResponse;
      const credentialToVerify = {
        id: credential.id,
        rawId: arrayBufferToBase64Url(credential.rawId as ArrayBuffer),
        response: {
          authenticatorData: arrayBufferToBase64Url(response.authenticatorData as ArrayBuffer),
          clientDataJSON: arrayBufferToBase64Url(response.clientDataJSON as ArrayBuffer),
          signature: arrayBufferToBase64Url(response.signature as ArrayBuffer),
          userHandle: response.userHandle ? arrayBufferToBase64Url(response.userHandle as ArrayBuffer) : undefined,
        },
        type: credential.type,
      };

      // Verify with server and get tokens
      const result = await apiBiometricLoginVerify(credentialToVerify, {
        deviceId: getDeviceId(),
        fingerprint: getFingerprint(),
        platform: getPlatform(),
        userAgent: navigator.userAgent,
      });

      setAccessToken(result.accessToken);
      const me = await apiGetMe();
      setUser({ email: me.email, fullName: `${me.firstName} ${me.lastName}`, phoneNumber: me.phone, kycLevel: me.kycLevel });
      return true;
    } catch (err) {
      console.error('Biometric login failed:', err);
      return false;
    }
  };

  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    phoneNumber: string,
  ): Promise<boolean> => {
    try {
      const nameParts = fullName.trim().split(' ');
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(' ') || firstName;
      const res = await apiSignup({
        phone: phoneNumber,
        email,
        password,
        firstName,
        lastName,
        deviceId: getDeviceId(),
        fingerprint: getFingerprint(),
        platform: getPlatform(),
      });
      setAccessToken(res.accessToken);
      setUser({ email, fullName, phoneNumber, kycLevel: 0 });
      return true;
    } catch (err) {
      console.error('[signUp] API error:', err);
      return false;
    }
  };

  const enableFingerprint = async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !window.PublicKeyCredential) return false;

    try {
      // Get registration options from server
      const options = await apiBiometricRegisterOptions(getPlatform());

      // Call WebAuthn API
      const credential = await navigator.credentials.create({
        publicKey: {
          ...options,
          user: {
            ...options.user,
            id: stringToArrayBuffer(options.user.id as string),
          },
          challenge: base64UrlToArrayBuffer(options.challenge as string),
          excludeCredentials: options.excludeCredentials?.map((cred: { id: string; type: string; transports?: string[] }) => ({
            ...cred,
            id: base64UrlToArrayBuffer(cred.id),
          })),
        },
      }) as PublicKeyCredential | null;

      if (!credential) return false;

      // Prepare credential for server verification
      const response = credential.response as AuthenticatorAttestationResponse;
      const credentialToStore = {
        id: credential.id,
        rawId: arrayBufferToBase64Url(credential.rawId as ArrayBuffer),
        response: {
          clientDataJSON: arrayBufferToBase64Url(response.clientDataJSON as ArrayBuffer),
          attestationObject: arrayBufferToBase64Url(response.attestationObject as ArrayBuffer),
        },
        type: credential.type,
      };

      // Send to server for storage
      await apiBiometricRegisterVerify(credentialToStore, {
        deviceId: getDeviceId(),
        fingerprint: getFingerprint(),
        platform: getPlatform(),
        userAgent: navigator.userAgent,
      });

      setHasFingerprintEnabled(true);
      localStorage.setItem(FINGERPRINT_STORAGE_KEY, 'true');
      return true;
    } catch (err) {
      console.error('Failed to enable fingerprint:', err);
      return false;
    }
  };

  const disableFingerprint = async (): Promise<void> => {
    try {
      await apiBiometricDisable();
      setHasFingerprintEnabled(false);
      localStorage.removeItem(FINGERPRINT_STORAGE_KEY);
    } catch (err) {
      console.error('Failed to disable fingerprint:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isInitialising,
        user,
        pendingOtpEmail,
        login,
        verifyLoginOtp,
        loginWithFingerprint,
        signUp,
        logout,
        hasFingerprintEnabled,
        enableFingerprint,
        disableFingerprint,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
