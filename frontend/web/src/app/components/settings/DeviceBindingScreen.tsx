import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, Smartphone, Globe, Monitor, Trash2, Shield, Clock, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiGetSettingsDevices, apiRevokeSettingsDevice, apiTrustSettingsDevice, type SettingsDeviceData, ApiError } from '../../../lib/api';

export function DeviceBindingScreen() {
  const navigate = useNavigate();
  const [devices, setDevices] = useState<SettingsDeviceData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [trusting, setTrusting] = useState<string | null>(null);

  useEffect(() => {
    loadDevices();
  }, []);

  const loadDevices = async () => {
    setIsLoading(true);
    try {
      const data = await apiGetSettingsDevices();
      setDevices(data);
    } catch {
      toast.error('Failed to load devices');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRevoke = async (deviceId: string) => {
    setRevoking(deviceId);
    try {
      await apiRevokeSettingsDevice(deviceId);
      toast.success('Device revoked');
      setDevices((prev) => prev.filter((d) => d.id !== deviceId));
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to revoke device';
      toast.error(msg);
    } finally {
      setRevoking(null);
    }
  };

  const handleTrust = async (deviceId: string) => {
    setTrusting(deviceId);
    try {
      await apiTrustSettingsDevice(deviceId);
      toast.success('Device trusted');
      await loadDevices();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to trust device';
      toast.error(msg);
    } finally {
      setTrusting(null);
    }
  };

  const getPlatformIcon = (platform: string) => {
    if (platform === 'ios' || platform === 'android') return <Smartphone className="w-5 h-5" />;
    if (platform === 'web') return <Globe className="w-5 h-5" />;
    return <Monitor className="w-5 h-5" />;
  };

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1689005046800-38a1f4f47a51?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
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
            <h1>Trusted Devices</h1>
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
          <div className="bg-primary/10 border border-primary/20 rounded-xl p-4">
            <p className="text-sm">
              <strong className="text-primary">Device Binding</strong> adds an extra layer of
              security by limiting access to trusted devices only.
            </p>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          ) : devices.length === 0 ? (
            <div className="text-center py-12">
              <Monitor className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-muted-foreground">No registered devices</p>
            </div>
          ) : (
            <div className="space-y-3">
              <h3 className="font-bold">Your Devices ({devices.length})</h3>
              {devices.map((device) => (
                <div key={device.id} className="bg-card border border-border rounded-xl p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 bg-primary/20 rounded-xl flex items-center justify-center flex-shrink-0">
                        {getPlatformIcon(device.platform)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-medium capitalize">{device.platform}</p>
                          {device.isCurrent && (
                            <span className="px-2 py-0.5 bg-green-500/20 text-green-500 text-xs font-medium rounded">
                              Current
                            </span>
                          )}
                          {device.trustedAt && (
                            <span className="px-2 py-0.5 bg-blue-500/20 text-blue-500 text-xs font-medium rounded">
                              Trusted
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{device.deviceId.slice(0, 12)}…</p>
                      </div>
                    </div>

                    {!device.isCurrent && (
                      <button
                        onClick={() => handleRevoke(device.id)}
                        disabled={revoking === device.id}
                        className="p-2 hover:bg-red-500/10 text-red-500 rounded-lg transition-colors"
                      >
                        {revoking === device.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-border">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Clock className="w-3 h-3" />
                      Last seen: {new Date(device.lastSeen).toLocaleDateString()}
                    </div>
                    {!device.trustedAt && !device.isCurrent && (
                      <button
                        onClick={() => handleTrust(device.id)}
                        disabled={trusting === device.id}
                        className="flex items-center gap-1 px-3 py-1 bg-primary/10 text-primary text-xs rounded-lg hover:bg-primary/20 transition-colors"
                      >
                        {trusting === device.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Shield className="w-3 h-3" />}
                        Trust
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-4">
            <p className="text-xs text-muted-foreground">
              <strong className="text-yellow-600 dark:text-yellow-400">Security Tip:</strong> If
              you see a device you don't recognize, revoke it immediately and change your password.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
