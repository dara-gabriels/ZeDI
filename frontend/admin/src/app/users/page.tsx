'use client';
import { useEffect, useState, useCallback } from 'react';
import { Nav } from '@/components/Nav';
import { listUsers, suspendUser, unsuspendUser, loadToken, type UserRow, ApiError } from '@/lib/api';
import { useRouter } from 'next/navigation';

const STATUS_COLORS: Record<string, string> = {
  ACTIVE: '#16a34a',
  SUSPENDED: '#dc2626',
  CLOSED: '#6b7280',
};

export default function UsersPage() {
  const router = useRouter();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listUsers(page, 20, query || undefined);
      setUsers(res.users);
      setTotal(res.total);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) router.push('/login');
    } finally {
      setLoading(false);
    }
  }, [page, query, router]);

  useEffect(() => { loadToken(); load(); }, [load]);

  const handleSuspend = async (user: UserRow) => {
    const reason = prompt(`Reason for suspending ${user.email}:`);
    if (!reason) return;
    setActionId(user.id);
    try {
      await suspendUser(user.id, reason);
      await load();
    } catch (e) { alert(e instanceof Error ? e.message : 'Failed'); }
    finally { setActionId(null); }
  };

  const handleUnsuspend = async (user: UserRow) => {
    if (!confirm(`Unsuspend ${user.email}?`)) return;
    setActionId(user.id);
    try {
      await unsuspendUser(user.id);
      await load();
    } catch (e) { alert(e instanceof Error ? e.message : 'Failed'); }
    finally { setActionId(null); }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Nav />
      <main style={{ flex: 1, padding: 32 }}>
        <h1 style={{ margin: '0 0 20px', fontSize: 22, fontWeight: 700 }}>Users ({total.toLocaleString()})</h1>

        <div style={{ marginBottom: 20 }}>
          <input
            type="search"
            placeholder="Search by email or name…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            style={{ padding: '9px 14px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, width: 320 }}
          />
        </div>

        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                {['Email', 'Full Name', 'KYC', 'Status', 'Joined', 'Actions'].map((h) => (
                  <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontWeight: 600, color: '#374151' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ padding: 32, textAlign: 'center', color: '#6b7280' }}>Loading…</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={6} style={{ padding: 32, textAlign: 'center', color: '#6b7280' }}>No users found</td></tr>
              ) : users.map((u) => (
                <tr key={u.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                  <td style={{ padding: '12px 16px' }}>{u.email}</td>
                  <td style={{ padding: '12px 16px', color: '#6b7280' }}>{u.fullName ?? '—'}</td>
                  <td style={{ padding: '12px 16px' }}>L{u.kycLevel}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ color: STATUS_COLORS[u.status] ?? '#6b7280', fontWeight: 600, fontSize: 12 }}>{u.status}</span>
                  </td>
                  <td style={{ padding: '12px 16px', color: '#6b7280' }}>{new Date(u.createdAt).toLocaleDateString()}</td>
                  <td style={{ padding: '12px 16px' }}>
                    {u.status === 'ACTIVE' && !u.isAdmin && (
                      <button
                        onClick={() => handleSuspend(u)}
                        disabled={actionId === u.id}
                        style={{ padding: '5px 12px', background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}
                      >
                        Suspend
                      </button>
                    )}
                    {u.status === 'SUSPENDED' && (
                      <button
                        onClick={() => handleUnsuspend(u)}
                        disabled={actionId === u.id}
                        style={{ padding: '5px 12px', background: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}
                      >
                        Unsuspend
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ marginTop: 16, display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}
            style={{ padding: '7px 14px', border: '1px solid #d1d5db', borderRadius: 6, cursor: page === 1 ? 'not-allowed' : 'pointer', background: '#fff' }}>
            ← Prev
          </button>
          <span style={{ fontSize: 14, color: '#6b7280' }}>Page {page}</span>
          <button onClick={() => setPage((p) => p + 1)} disabled={users.length < 20}
            style={{ padding: '7px 14px', border: '1px solid #d1d5db', borderRadius: 6, cursor: users.length < 20 ? 'not-allowed' : 'pointer', background: '#fff' }}>
            Next →
          </button>
        </div>
      </main>
    </div>
  );
}
