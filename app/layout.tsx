import type { Metadata, Viewport } from 'next';
import './globals.css';
import { DbProvider } from '@/lib/store';
import { ThemeProvider } from '@/components/theme';

export const metadata: Metadata = {
  title: 'TradeSabi — Your business, understood',
  description: 'Voice-first bookkeeping for Nigerian market traders and small businesses.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0f7a55' };

// Applies the saved theme before paint so there is no flash of the wrong theme.
const themeScript = `(function(){try{var p=localStorage.getItem('tradesabi.theme')||'system';var d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <DbProvider>
          <ThemeProvider>{children}</ThemeProvider>
        </DbProvider>
      </body>
    </html>
  );
}
