import { useState, useEffect, useCallback } from 'react';
import { Bot, X, Settings, Loader2, RefreshCw, CheckCircle, ChevronRight, Clock } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import {
  apiListAgentSuggestions,
  apiApproveAgentSuggestion,
  apiRejectAgentSuggestion,
  apiGenerateAgentSuggestions,
  apiListAgentActions,
  apiReverseAgentAction,
  type AgentSuggestionData,
  type AgentActionData,
  ApiError,
} from '../../lib/api';

const PRIORITY_COLOUR: Record<string, string> = {
  HIGH: 'text-red-500',
  MEDIUM: 'text-yellow-500',
  LOW: 'text-muted-foreground',
};

function koboToNaira(kobo: string): string {
  return (Number(kobo) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function ReversalBadge({ deadline, reversedAt }: { deadline: string | null; reversedAt: string | null }) {
  if (reversedAt) return <span className="text-xs text-muted-foreground">Reversed</span>;
  if (!deadline) return null;
  const hoursLeft = Math.max(0, Math.round((new Date(deadline).getTime() - Date.now()) / 3_600_000));
  if (hoursLeft === 0) return <span className="text-xs text-muted-foreground">Window expired</span>;
  return (
    <span className="text-xs text-primary flex items-center gap-1">
      <Clock className="w-3 h-3" />
      Reversible ({hoursLeft}h left)
    </span>
  );
}

export function Agent() {
  const [view, setView] = useState<'suggestions' | 'detail' | 'history'>('suggestions');
  const [suggestions, setSuggestions] = useState<AgentSuggestionData[]>([]);
  const [actions, setActions] = useState<AgentActionData[]>([]);
  const [selected, setSelected] = useState<AgentSuggestionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [generating, setGenerating] = useState(false);

  const loadSuggestions = useCallback(async () => {
    try {
      const data = await apiListAgentSuggestions();
      setSuggestions(data);
    } catch {
      toast.error('Failed to load suggestions');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadActions = useCallback(async () => {
    try {
      const data = await apiListAgentActions();
      setActions(data);
    } catch {
      toast.error('Failed to load action history');
    }
  }, []);

  useEffect(() => {
    loadSuggestions();
  }, [loadSuggestions]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const { created } = await apiGenerateAgentSuggestions();
      toast.success(created > 0 ? `${created} new suggestion${created > 1 ? 's' : ''} generated` : 'No new suggestions');
      await loadSuggestions();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to generate suggestions');
    } finally {
      setGenerating(false);
    }
  };

  const handleApprove = async (suggestionId: string) => {
    setActing(true);
    toast.loading('Executing…', { id: 'act' });
    try {
      await apiApproveAgentSuggestion(suggestionId);
      toast.success('Action executed', { id: 'act' });
      setView('suggestions');
      setSelected(null);
      await loadSuggestions();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to execute action';
      toast.error(msg, { id: 'act' });
    } finally {
      setActing(false);
    }
  };

  const handleReject = async (suggestionId: string) => {
    setActing(true);
    try {
      await apiRejectAgentSuggestion(suggestionId);
      toast.success('Suggestion dismissed');
      setView('suggestions');
      setSelected(null);
      setSuggestions((prev) => prev.filter((s) => s.id !== suggestionId));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to dismiss');
    } finally {
      setActing(false);
    }
  };

  const handleReverse = async (actionId: string) => {
    toast.loading('Reversing…', { id: 'rev' });
    try {
      const updated = await apiReverseAgentAction(actionId);
      toast.success('Action reversed', { id: 'rev' });
      setActions((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to reverse';
      toast.error(msg, { id: 'rev' });
    }
  };

  // ── Detail view ────────────────────────────────────────────────────────────

  if (view === 'detail' && selected) {
    return (
      <div className="min-h-screen bg-background">
        <div className="bg-card border-b border-border px-4 py-4">
          <div className="max-w-lg mx-auto flex items-center justify-between">
            <button onClick={() => { setView('suggestions'); setSelected(null); }}
              className="p-2 hover:bg-accent rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
            <h2>Review suggestion</h2>
            <div className="w-9" />
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
          <div className="bg-card border border-border rounded-2xl p-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Bot className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className={`text-xs font-medium mb-1 ${PRIORITY_COLOUR[selected.priority]}`}>
                  {selected.priority} PRIORITY
                </p>
                <h3 className="mb-1">{selected.title}</h3>
                <p className="text-xs text-muted-foreground">Suggested by ZeDI Agent</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <h4 className="mb-2">Reason</h4>
                <p className="text-sm text-muted-foreground">{selected.reason}</p>
              </div>
              <div>
                <h4 className="mb-2">Impact</h4>
                <p className="text-sm text-muted-foreground">{selected.impact}</p>
              </div>
              <div className="flex items-center justify-between p-3 bg-primary/5 border border-primary/20 rounded-xl">
                <span className="text-sm">Reversible within 24h</span>
                <span className="text-sm text-primary flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" />
                  {selected.reversible ? 'Yes' : 'No'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => handleApprove(selected.id)}
              disabled={acting}
              className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {acting ? 'Executing…' : 'Approve'}
            </button>
            <button
              onClick={() => handleReject(selected.id)}
              disabled={acting}
              className="flex-1 py-3 bg-secondary text-secondary-foreground rounded-xl hover:bg-secondary/80 transition-colors disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── History view ───────────────────────────────────────────────────────────

  if (view === 'history') {
    return (
      <div className="min-h-screen bg-background">
        <div className="bg-card border-b border-border px-4 py-4">
          <div className="max-w-lg mx-auto flex items-center justify-between">
            <button onClick={() => setView('suggestions')}
              className="p-2 hover:bg-accent rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
            <h2>Action history</h2>
            <div className="w-9" />
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-3">
          {actions.length === 0 && (
            <p className="text-center text-muted-foreground py-8">No actions yet</p>
          )}
          {actions.map((action) => (
            <div key={action.id} className="bg-card border border-border rounded-2xl p-4">
              <p className="font-medium mb-1 text-sm">{action.description}</p>
              {action.amountKobo && (
                <p className="text-sm text-primary font-numeric mb-1">₦{koboToNaira(action.amountKobo)}</p>
              )}
              <div className="flex items-center justify-between mt-2">
                <ReversalBadge deadline={action.reversibilityDeadline} reversedAt={action.reversedAt} />
                {action.reversible && !action.reversedAt && action.reversibilityDeadline &&
                  new Date(action.reversibilityDeadline) > new Date() && (
                    <button
                      onClick={() => handleReverse(action.id)}
                      className="text-xs text-primary hover:underline"
                    >
                      Undo
                    </button>
                  )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {new Date(action.createdAt).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Main suggestions view ──────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-card border-b border-border px-4 py-4">
        <div className="max-w-lg mx-auto">
          <h1>ZeDI Agent</h1>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
        {/* Status card */}
        <div className="bg-gradient-to-br from-primary/5 to-primary/10 border border-primary/20 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-primary/10 rounded-xl">
              <Bot className="w-6 h-6 text-primary" />
            </div>
            <div className="flex-1">
              <h3 className="mb-1">Agent Status</h3>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-primary rounded-full" />
                <span className="text-sm text-primary">Active</span>
              </div>
            </div>
            <Link to="/agent/settings" className="p-2 hover:bg-primary/10 rounded-lg transition-colors">
              <Settings className="w-5 h-5 text-primary" />
            </Link>
          </div>
          <p className="text-sm text-muted-foreground">
            Mode: <span className="text-foreground">Suggest only</span>
          </p>
        </div>

        {/* Suggestions */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3>Suggested actions</h3>
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="p-2 hover:bg-accent rounded-lg transition-colors"
              title="Refresh suggestions"
            >
              <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
          ) : suggestions.length === 0 ? (
            <div className="text-center py-6">
              <p className="text-muted-foreground text-sm mb-3">No suggestions at this time</p>
              <button
                onClick={handleGenerate}
                disabled={generating}
                className="text-sm text-primary hover:underline"
              >
                {generating ? 'Generating…' : 'Generate suggestions'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {suggestions.map((s) => (
                <div key={s.id} className="p-4 bg-secondary rounded-xl">
                  <div className="flex items-start gap-3 mb-3">
                    <div className="p-2 bg-primary/10 rounded-lg">
                      <Bot className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1">
                      <p className={`text-xs font-medium mb-0.5 ${PRIORITY_COLOUR[s.priority]}`}>
                        {s.priority}
                      </p>
                      <h4 className="mb-1">{s.title}</h4>
                      <p className="text-sm text-muted-foreground line-clamp-2">{s.reason}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setSelected(s); setView('detail'); }}
                      className="flex-1 py-2 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 transition-colors"
                    >
                      Review
                    </button>
                    <button
                      onClick={() => handleReject(s.id)}
                      className="flex-1 py-2 bg-background border border-border rounded-lg text-sm hover:bg-accent transition-colors"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Action history link */}
        <button
          onClick={async () => { await loadActions(); setView('history'); }}
          className="w-full bg-card border border-border rounded-2xl p-4 text-left hover:bg-accent transition-colors flex items-center justify-between"
        >
          <span className="text-sm font-medium">View action history</span>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </button>

        {/* About */}
        <div className="rounded-2xl p-6 border border-border/20" style={{ backgroundColor: 'var(--soft-lilac)' }}>
          <h4 className="mb-2">About ZeDI Agent</h4>
          <p className="text-sm text-muted-foreground">
            ZeDI Agent assists with financial decisions but never overrides your control. All
            automated actions are reversible within 24 hours and require your explicit approval.
          </p>
        </div>
      </div>
    </div>
  );
}
