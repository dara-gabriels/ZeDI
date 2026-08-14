'use client';
import { useEffect, useState } from 'react';
import { Nav } from '@/components/Nav';
import { getStats, loadToken, type AdminStats, ApiError } from '@/lib/api';
import { useRouter } from 'next/navigation';

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '20px 24px' }}>
      <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 700 }}>{value}</div>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    loadToken();
    getStats()
      .then(setStats)
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) router.push('/login');
        else setError(e.message);
      });
  }, [router]);

  const formatNaira = (kobo: string) =>
    `₦${(Number(kobo) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Nav />
      <main style={{ flex: 1, padding: 32 }}>
        <h1 style={{ margin: '0 0 24px', fontSize: 22, fontWeight: 700 }}>Dashboard</h1>

        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '12px 16px', marginBottom: 24, color: '#dc2626' }}>
            {error}
          </div>
        )}

        {!stats ? (
          <div style={{ color: '#6b7280' }}>Loading…</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
            <StatCard label="Total Users" value={stats.totalUsers.toLocaleString()} />
            <StatCard label="Active Users" value={stats.activeUsers.toLocaleString()} />
            <StatCard label="Suspended Users" value={stats.suspendedUsers.toLocaleString()} />
            <StatCard label="Total Wallet Balance" value={formatNaira(stats.totalWalletBalanceKobo)} />
            <StatCard label="Open Tickets" value={stats.openTickets} />
            <StatCard label="Pending KYC Verifications" value={stats.pendingKycVerifications} />
          </div>
        )}
      </main>
    </div>
  );
}
