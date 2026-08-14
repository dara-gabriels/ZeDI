import { useState, useEffect, useCallback } from 'react';
import { Bot, Sparkles, AlertTriangle, Shield, Info, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  apiGetAgentSettings,
  apiUpdateAgentSettings,
  type AgentSettingsData,
  ApiError,
} from '../../lib/api';

function Toggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={() => onChange(!checked)}
      disabled={disabled}
      className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ml-4 ${
        checked && !disabled ? 'bg-primary' : 'bg-muted'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
          checked && !disabled ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function AgentSettings() {
  const [settings, setSettings] = useState<AgentSettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiGetAgentSettings();
      setSettings(data);
    } catch {
      toast.error('Failed to load agent settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const update = async (patch: Partial<AgentSettingsData>) => {
    if (!settings) return;
    const optimistic = { ...settings, ...patch };
    setSettings(optimistic);
    setSaving(true);
    try {
      const updated = await apiUpdateAgentSettings(patch);
      setSettings(updated);
    } catch (err) {
      setSettings(settings); // rollback
      toast.error(err instanceof ApiError ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAgent = () => {
    if (!settings) return;
    update({ enabled: !settings.enabled });
    toast.success(settings.enabled ? 'Agent disabled' : 'Agent enabled');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const s = settings!;

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-card border-b border-border px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <h1>Agent Settings</h1>
          {saving && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
        {/* Agent on/off */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-primary/10 rounded-xl">
              <Bot className="w-6 h-6 text-primary" />
            </div>
            <div className="flex-1">
              <h3 className="mb-1">ZeDI Agent</h3>
              <p className="text-sm text-muted-foreground">
                {s.enabled ? 'Active and monitoring' : 'Currently disabled'}
              </p>
            </div>
            <Toggle checked={s.enabled} onChange={handleToggleAgent} />
          </div>
          <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
            <p className="text-sm text-muted-foreground">
              The ZeDI Agent helps you manage your finances smarter by analysing spending patterns,
              suggesting optimisations, and automating routine tasks based on your permissions.
            </p>
          </div>
        </div>

        {/* Automation permissions */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="mb-4">Automation permissions</h3>
          <div className="space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <h4>Auto-allocate incoming funds</h4>
                </div>
                <p className="text-sm text-muted-foreground">
                  Automatically distribute wallet deposits to your expense envelopes
                </p>
              </div>
              <Toggle
                checked={s.autoAllocate}
                onChange={(v) => update({ autoAllocate: v })}
                disabled={!s.enabled}
              />
            </div>

            <div className="h-px bg-border" />

            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <AlertTriangle className="w-4 h-4 text-primary" />
                  <h4>Auto-fund bills before due date</h4>
                </div>
                <p className="text-sm text-muted-foreground">
                  Ensure Bills & Utilities has sufficient balance 2 days before each due date
                </p>
              </div>
              <Toggle
                checked={s.autoFundBills}
                onChange={(v) => update({ autoFundBills: v })}
                disabled={!s.enabled}
              />
            </div>

            <div className="h-px bg-border" />

            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <Shield className="w-4 h-4 text-primary" />
                  <h4>Auto-pay verified services</h4>
                </div>
                <p className="text-sm text-muted-foreground">
                  Pay recurring bills automatically when due (requires Bills & Utilities balance)
                </p>
              </div>
              <Toggle
                checked={s.autoPayServices}
                onChange={(v) => update({ autoPayServices: v })}
                disabled={!s.enabled}
              />
            </div>
          </div>
        </div>

        {/* Active permissions summary */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="mb-4">Active permissions</h3>
          <div className="space-y-2">
            {!s.enabled && (
              <p className="text-sm text-muted-foreground">Agent is currently disabled</p>
            )}
            {s.enabled && (
              <>
                {s.autoAllocate && (
                  <div className="flex items-center gap-2 text-sm">
                    <div className="w-2 h-2 rounded-full bg-primary" />
                    <span>Auto-allocate incoming deposits</span>
                  </div>
                )}
                {s.autoFundBills && (
                  <div className="flex items-center gap-2 text-sm">
                    <div className="w-2 h-2 rounded-full bg-primary" />
                    <span>Auto-fund bills before due date</span>
                  </div>
                )}
                {s.autoPayServices && (
                  <div className="flex items-center gap-2 text-sm">
                    <div className="w-2 h-2 rounded-full bg-primary" />
                    <span>Auto-pay verified recurring services</span>
                  </div>
                )}
                {!s.autoAllocate && !s.autoFundBills && !s.autoPayServices && (
                  <p className="text-sm text-muted-foreground">
                    No automations enabled — agent runs in suggest-only mode.
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {/* About */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-muted-foreground mt-0.5 flex-shrink-0" />
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                Default mode is <strong className="text-foreground">suggest-only</strong>. Every
                automation can be turned on or off independently.
              </p>
              <p>
                All executed actions are reversible within 24 hours. You will always see what
                the agent did and why.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
