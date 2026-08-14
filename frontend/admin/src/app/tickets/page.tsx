'use client';
import { useEffect, useState, useCallback } from 'react';
import { Nav } from '@/components/Nav';
import { listTickets, resolveTicket, replyToTicket, loadToken, type TicketRow, ApiError } from '@/lib/api';
import { useRouter } from 'next/navigation';

const PRIORITY_COLORS: Record<string, string> = {
  URGENT: '#dc2626', HIGH: '#d97706', MEDIUM: '#2563eb', LOW: '#6b7280',
};

export default function TicketsPage() {
  const router = useRouter();
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listTickets(statusFilter);
      setTickets(res.tickets);
      setTotal(res.total);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) router.push('/login');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, router]);

  useEffect(() => { loadToken(); load(); }, [load]);

  const handleReply = async (ticketId: string) => {
    const message = prompt('Reply message:');
    if (!message) return;
    setActionId(ticketId);
    try { await replyToTicket(ticketId, message); alert('Reply sent.'); }
    catch (e) { alert(e instanceof Error ? e.message : 'Failed'); }
    finally { setActionId(null); }
  };

  const handleResolve = async (ticketId: string) => {
    if (!confirm('Mark this ticket as resolved?')) return;
    setActionId(ticketId);
    try { await resolveTicket(ticketId); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : 'Failed'); }
    finally { setActionId(null); }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Nav />
      <main style={{ flex: 1, padding: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Support Tickets ({total})</h1>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14 }}
          >
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>

        {loading ? (
          <div style={{ color: '#6b7280' }}>Loading…</div>
        ) : tickets.length === 0 ? (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 48, textAlign: 'center', color: '#6b7280' }}>
            No {statusFilter.toLowerCase()} tickets
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {tickets.map((t) => (
              <div key={t.id} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '16px 20px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>{t.subject}</div>
                    <div style={{ fontSize: 13, color: '#6b7280', marginTop: 3 }}>
                      {t.user?.email ?? 'Unknown'} · {t.category}
                      <span style={{ marginLeft: 10, color: PRIORITY_COLORS[t.priority] ?? '#6b7280', fontWeight: 600 }}>{t.priority}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 3 }}>{new Date(t.createdAt).toLocaleString()}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexShrink: 0, marginLeft: 16 }}>
                    <button
                      onClick={() => handleReply(t.id)}
                      disabled={actionId === t.id}
                      style={{ padding: '6px 14px', background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: 7, cursor: 'pointer', fontSize: 13 }}
                    >
                      Reply
                    </button>
                    {t.status !== 'RESOLVED' && t.status !== 'CLOSED' && (
                      <button
                        onClick={() => handleResolve(t.id)}
                        disabled={actionId === t.id}
                        style={{ padding: '6px 14px', background: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0', borderRadius: 7, cursor: 'pointer', fontSize: 13 }}
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
