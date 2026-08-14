import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ZeDI Admin',
  description: 'ZeDI internal admin console',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#f9fafb', color: '#111' }}>
        {children}
      </body>
    </html>
  );
}
