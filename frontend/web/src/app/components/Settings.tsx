import { Moon, Sun, Bell, Shield, ChevronRight, Smartphone, ArrowLeft, Fingerprint, Lock, MessageSquare } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useState } from 'react';

export function Settings() {
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { hasFingerprintEnabled, enableFingerprint, disableFingerprint, logout } = useAuth();
  const [has2FA, setHas2FA] = useState(false);
  const [hasPushNotif, setHasPushNotif] = useState(true);
  const [hasEmailNotif, setHasEmailNotif] = useState(true);
  const [hasSMSNotif, setHasSMSNotif] = useState(false);

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1615714880989-1b48c82d8f45?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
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
          <h1>Settings</h1>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
        {/* Appearance */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="mb-4">Appearance</h3>

          <div className="space-y-3">
            {/* Theme Toggle */}
            <div className="flex items-center justify-between p-4 bg-secondary rounded-xl">
              <div className="flex items-center gap-3">
                {theme === 'light' ? (
                  <Moon className="w-5 h-5 text-primary" />
                ) : (
                  <Sun className="w-5 h-5 text-primary" />
                )}
                <div>
                  <h4 className="mb-1">Theme</h4>
                  <p className="text-sm text-muted-foreground">
                    {theme === 'light' ? 'Light mode' : 'Dark mode'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  toggleTheme();
                  toast.success(theme === 'light' ? 'Dark mode enabled' : 'Light mode enabled');
                }}
                className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                  theme === 'dark' ? 'bg-primary' : 'bg-muted'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    theme === 'dark' ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Security */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="mb-4">Security</h3>

          <div className="space-y-3">
            {/* Biometric Toggle */}
            <div className="flex items-center justify-between p-4 bg-secondary rounded-xl">
              <div className="flex items-center gap-3">
                <Fingerprint className="w-5 h-5 text-primary" />
                <div>
                  <h4 className="mb-1">Biometric Authentication</h4>
                  <p className="text-sm text-muted-foreground">
                    {hasFingerprintEnabled
                      ? 'Face ID / Fingerprint enabled'
                      : 'Use Face ID or Fingerprint to sign in'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (hasFingerprintEnabled) {
                    disableFingerprint();
                    toast.success('Biometric login disabled');
                  } else {
                    enableFingerprint();
                    toast.success('Biometric login enabled', {
                      description: 'You can now sign in using Face ID or Fingerprint'
                    });
                  }
                }}
                className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                  hasFingerprintEnabled ? 'bg-primary' : 'bg-muted'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    hasFingerprintEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <button
              onClick={() => navigate('/settings/change-pin')}
              className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Lock className="w-5 h-5 text-primary" />
                <span>Change PIN</span>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>

            {/* 2FA Toggle */}
            <div className="flex items-center justify-between p-4 bg-secondary rounded-xl">
              <div className="flex items-center gap-3">
                <Shield className="w-5 h-5 text-primary" />
                <div>
                  <h4 className="mb-1">Two-Factor Authentication (2FA)</h4>
                  <p className="text-sm text-muted-foreground">
                    {has2FA ? 'Extra security enabled' : 'Add an extra layer of security'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (has2FA) {
                    setHas2FA(false);
                    toast.success('2FA disabled');
                  } else {
                    setHas2FA(true);
                    toast.success('2FA enabled', {
                      description: 'You will be asked for a code on login'
                    });
                  }
                }}
                className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                  has2FA ? 'bg-primary' : 'bg-muted'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    has2FA ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Device Binding */}
            <button
              onClick={() => navigate('/settings/device-binding')}
              className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Smartphone className="w-5 h-5 text-primary" />
                <div className="text-left">
                  <h4 className="mb-1">Device Binding</h4>
                  <p className="text-sm text-muted-foreground">Manage trusted devices</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>

            {/* Session Management */}
            <button
              onClick={() => navigate('/settings/sessions')}
              className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Shield className="w-5 h-5 text-primary" />
                <div className="text-left">
                  <h4 className="mb-1">Active Sessions</h4>
                  <p className="text-sm text-muted-foreground">Manage your active sessions</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          {/* Biometric Setup Guide */}
          {hasFingerprintEnabled && (
            <div className="mt-4 bg-primary/10 border border-primary/20 rounded-xl p-4">
              <h4 className="font-medium text-sm mb-2 text-primary">Biometric Login Active</h4>
              <p className="text-xs text-muted-foreground mb-3">
                You can now sign in using Face ID or Fingerprint. Log out and return to the login screen to test it.
              </p>
              <div className="flex gap-2 text-xs">
                <div className="flex items-center gap-1 text-green-400">
                  <div className="w-1.5 h-1.5 rounded-full bg-green-400"></div>
                  <span>Enabled</span>
                </div>
                <div className="text-muted-foreground">•</div>
                <div className="text-muted-foreground">Auto-trigger on login</div>
              </div>
            </div>
          )}
        </div>

        {/* Notifications */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="mb-4">Notifications</h3>

          <div className="space-y-3">
            {/* Push Notifications */}
            <div className="flex items-center justify-between p-4 bg-secondary rounded-xl">
              <div className="flex items-center gap-3">
                <Bell className="w-5 h-5 text-primary" />
                <div>
                  <h4 className="mb-1">Push Notifications</h4>
                  <p className="text-sm text-muted-foreground">Receive alerts on your device</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setHasPushNotif(!hasPushNotif);
                  toast.success(hasPushNotif ? 'Push notifications disabled' : 'Push notifications enabled');
                }}
                className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                  hasPushNotif ? 'bg-primary' : 'bg-muted'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    hasPushNotif ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Email Notifications */}
            <div className="flex items-center justify-between p-4 bg-secondary rounded-xl">
              <div className="flex items-center gap-3">
                <Smartphone className="w-5 h-5 text-primary" />
                <div>
                  <h4 className="mb-1">Email Notifications</h4>
                  <p className="text-sm text-muted-foreground">Get updates via email</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setHasEmailNotif(!hasEmailNotif);
                  toast.success(hasEmailNotif ? 'Email notifications disabled' : 'Email notifications enabled');
                }}
                className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                  hasEmailNotif ? 'bg-primary' : 'bg-muted'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    hasEmailNotif ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* SMS Notifications */}
            <div className="flex items-center justify-between p-4 bg-secondary rounded-xl">
              <div className="flex items-center gap-3">
                <MessageSquare className="w-5 h-5 text-primary" />
                <div>
                  <h4 className="mb-1">SMS Notifications</h4>
                  <p className="text-sm text-muted-foreground">Receive updates via text message</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setHasSMSNotif(!hasSMSNotif);
                  toast.success(hasSMSNotif ? 'SMS notifications disabled' : 'SMS notifications enabled');
                }}
                className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                  hasSMSNotif ? 'bg-primary' : 'bg-muted'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    hasSMSNotif ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* SMS Charges Warning */}
            {hasSMSNotif && (
              <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-4">
                <p className="text-xs text-yellow-600 dark:text-yellow-400">
                  <strong>⚠️ Standard SMS charges may apply.</strong> Your mobile carrier may charge for SMS messages. Check your plan details to avoid unexpected fees.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* About */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="mb-4">About</h3>

          <div className="space-y-2">
            <button
              onClick={() => navigate('/about')}
              className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
            >
              <span>Terms of Service</span>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>

            <button
              onClick={() => navigate('/about')}
              className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
            >
              <span>Privacy Policy</span>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>

            <button
              onClick={() => navigate('/help-support')}
              className="w-full flex items-center justify-between p-4 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
            >
              <span>Help & Support</span>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          <div className="mt-6 pt-6 border-t border-border">
            <p className="text-sm text-muted-foreground text-center">
              ZeDI Wallet v1.0.0
            </p>
            <p className="text-xs text-muted-foreground text-center mt-1">
              © 2026 ZeDI. All rights reserved.
            </p>
          </div>
        </div>

        {/* Danger Zone */}
        <div className="bg-card border border-destructive/20 rounded-2xl p-6">
          <h3 className="mb-4 text-destructive">Danger Zone</h3>

          <button
            onClick={() => {
              void logout().then(() => {
                toast.success('Logged out successfully');
                navigate('/login');
              });
            }}
            className="w-full py-3 bg-destructive/10 text-destructive rounded-xl hover:bg-destructive/20 transition-colors"
          >
            Log Out
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}
