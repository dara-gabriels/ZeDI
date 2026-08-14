'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { setToken } from '@/lib/api';
import { useRouter } from 'next/navigation';

const links = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/users', label: 'Users' },
  { href: '/kyc', label: 'KYC Queue' },
  { href: '/tickets', label: 'Tickets' },
];

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = () => {
    setToken(null);
    router.push('/login');
  };

  return (
    <nav style={{ background: '#1e293b', color: '#fff', width: 220, minHeight: '100vh', display: 'flex', flexDirection: 'column', padding: '24px 0' }}>
      <div style={{ padding: '0 20px 24px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div style={{ fontWeight: 700, fontSize: 18 }}>ZeDI Admin</div>
        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Internal Console</div>
      </div>
      <div style={{ flex: 1, padding: '16px 12px' }}>
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            style={{
              display: 'block',
              padding: '10px 12px',
              borderRadius: 8,
              color: pathname.startsWith(l.href) ? '#fff' : '#94a3b8',
              background: pathname.startsWith(l.href) ? 'rgba(255,255,255,0.1)' : 'transparent',
              textDecoration: 'none',
              fontSize: 14,
              fontWeight: pathname.startsWith(l.href) ? 600 : 400,
              marginBottom: 2,
            }}
          >
            {l.label}
          </Link>
        ))}
      </div>
      <div style={{ padding: '16px 12px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        <button
          onClick={handleLogout}
          style={{ width: '100%', padding: '10px 12px', background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', textAlign: 'left', fontSize: 14, borderRadius: 8 }}
        >
          Sign Out
        </button>
      </div>
    </nav>
  );
}
