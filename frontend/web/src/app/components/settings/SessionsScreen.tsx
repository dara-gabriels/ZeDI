import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, Monitor, Smartphone, Globe, LogOut, AlertTriangle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  apiGetSessions,
  apiRevokeSession,
  apiRevokeAllSessions,
  type SessionData,
} from '../../../lib/api';

export function SessionsScreen() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<SessionData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRevoking, setIsRevoking] = useState<string | null>(null);
  const [isRevokingAll, setIsRevokingAll] = useState(false);

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    setIsLoading(true);
    try {
      const res = await apiGetSessions();
      setSessions(res.sessions);
    } catch {
      toast.error('Failed to load sessions');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setIsRevoking(sessionId);
    try {
      await apiRevokeSession(sessionId);
      toast.success('Session revoked');
      setSessions((prev: SessionData[]) => prev.filter((s: SessionData) => s.id !== sessionId));
    } catch {
      toast.error('Failed to revoke session');
    } finally {
      setIsRevoking(null);
    }
  };

  const handleRevokeAll = async () => {
    if (!confirm('Are you sure? This will log you out from all devices including this one.')) {
      return;
    }
    setIsRevokingAll(true);
    try {
      await apiRevokeAllSessions();
      toast.success('All sessions revoked');
      navigate('/login');
    } catch {
      toast.error('Failed to revoke sessions');
      setIsRevokingAll(false);
    }
  };

  const getDeviceIcon = (deviceId: string) => {
    if (deviceId.includes('mobile') || deviceId.includes('ios') || deviceId.includes('android')) {
      return <Smartphone className="w-5 h-5" />;
    }
    if (deviceId.includes('web')) {
      return <Globe className="w-5 h-5" />;
    }
    return <Monitor className="w-5 h-5" />;
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleString();
  };

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1557683316-973673baf926?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm pointer-events-none" />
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
            <h1 className="text-xl font-bold">Active Sessions</h1>
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
          {/* Warning */}
          <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-yellow-600 dark:text-yellow-400">
                If you see any unfamiliar sessions, revoke them immediately and change your password.
              </p>
            </div>
          </div>

          {/* Sessions List */}
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          ) : sessions.length === 0 ? (
            <div className="text-center py-12">
              <Monitor className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-muted-foreground">No active sessions</p>
            </div>
          ) : (
            <div className="bg-card border border-border rounded-2xl p-4 space-y-4">
              {sessions.map((session: SessionData) => (
                <div
                  key={session.id}
                  className={`flex items-center justify-between p-4 bg-secondary rounded-xl ${
                    session.isCurrent ? 'border-2 border-primary' : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary/10 rounded-lg">
                      {getDeviceIcon(session.deviceId)}
                    </div>
                    <div>
                      <p className="font-medium">
                        {session.isCurrent ? 'Current Session' : 'Active Session'}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Expires: {formatDate(session.expiredAt)}
                      </p>
                    </div>
                  </div>
                  {!session.isCurrent && (
                    <button
                      onClick={() => handleRevokeSession(session.id)}
                      disabled={isRevoking === session.id}
                      className="p-2 hover:bg-destructive/10 text-destructive rounded-lg transition-colors"
                    >
                      {isRevoking === session.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <LogOut className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Revoke All */}
          {!isLoading && sessions.length > 0 && (
            <button
              onClick={handleRevokeAll}
              disabled={isRevokingAll}
              className="w-full py-3 bg-destructive/10 text-destructive rounded-xl hover:bg-destructive/20 transition-colors flex items-center justify-center gap-2"
            >
              {isRevokingAll ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogOut className="w-4 h-4" />
              )}
              Revoke All Sessions
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
