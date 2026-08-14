'use client';
import { useEffect, useState } from 'react';
import { Nav } from '@/components/Nav';
import { getKycQueue, approveKyc, rejectKyc, loadToken, type KycQueueItem, ApiError } from '@/lib/api';
import { useRouter } from 'next/navigation';

export default function KycPage() {
  const router = useRouter();
  const [items, setItems] = useState<KycQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionRef, setActionRef] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await getKycQueue();
      setItems(data);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) router.push('/login');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadToken(); load(); }, []);

  const handleApprove = async (ref: string) => {
    if (!confirm('Approve this KYC verification?')) return;
    setActionRef(ref);
    try { await approveKyc(ref); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : 'Failed'); }
    finally { setActionRef(null); }
  };

  const handleReject = async (ref: string) => {
    const reason = prompt('Rejection reason:');
    if (!reason) return;
    setActionRef(ref);
    try { await rejectKyc(ref, reason); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : 'Failed'); }
    finally { setActionRef(null); }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Nav />
      <main style={{ flex: 1, padding: 32 }}>
        <h1 style={{ margin: '0 0 24px', fontSize: 22, fontWeight: 700 }}>KYC Queue ({items.length})</h1>

        {loading ? (
          <div style={{ color: '#6b7280' }}>Loading…</div>
        ) : items.length === 0 ? (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 48, textAlign: 'center', color: '#6b7280' }}>
            No pending verifications
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {items.map((item) => (
              <div key={item.reference} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{item.fullName ?? item.email}</div>
                  <div style={{ fontSize: 13, color: '#6b7280', marginTop: 2 }}>{item.email} · Level {item.kycLevel} · {item.verificationType}</div>
                  <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>Ref: {item.reference} · {new Date(item.createdAt).toLocaleDateString()}</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    onClick={() => handleApprove(item.reference)}
                    disabled={actionRef === item.reference}
                    style={{ padding: '7px 16px', background: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 13 }}
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => handleReject(item.reference)}
                    disabled={actionRef === item.reference}
                    style={{ padding: '7px 16px', background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 13 }}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
