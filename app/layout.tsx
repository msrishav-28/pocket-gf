import type { Metadata, Viewport } from 'next'
import './fonts.css'
import './globals.css'

// Keep the baseline's Latin preloads; the original font bytes and all subsets
// are served locally so compilation never needs Google Fonts access.
const preloadedFonts = [
  '43c350648fd14a8b-s.p.woff2',
  '98eeb2e184c418f7-s.p.woff2',
  'ef82272427080bd9-s.p.woff2',
  '2e26256c9954d9e9-s.p.woff2',
  '4e015ec2e492d98a-s.p.woff2',
  'a843f7d47ad56376-s.p.woff2',
  'f88638ee8cb7eeb2-s.p.woff2',
  '68180864d7f93f02-s.p.woff2',
  '110cbef534704ef8-s.p.woff2',
  '5c0c2bcbaa4149ca-s.p.woff2',
]

export const metadata: Metadata = {
  title: 'Maison du Désir — A Love Letter on Blush Paper | Intimate Character Salon',
  description:
    'An intimate, editorial roleplay salon across eight living female archetypes. Configure scenarios, roleplay intensity, and long-term memories on warm blush paper.',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

const THEME_INIT_SCRIPT = `(function(){var k='maison-du-desir:theme';var p=null;try{p=window.localStorage.getItem(k)}catch(e){}var d=p==='dark'||(p!=='light'&&typeof window.matchMedia==='function'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.classList.toggle('light',!d);r.dataset.themePreference=(p==='light'||p==='dark')?p:'system';r.dataset.resolvedTheme=d?'dark':'light';r.style.colorScheme=d?'dark':'light';var c=d?'#0e1736':'#fce1e3';var ms=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<ms.length;i++){ms[i].setAttribute('content',c);ms[i].removeAttribute('media');}})();`

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: '#fce1e3',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {preloadedFonts.map((font) => (
          <link key={font} rel="preload" href={`/fonts/${font}`} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
      </head>
      <body className="antialiased selection:bg-[var(--accent-primary)] selection:text-[var(--ink-on-accent)]">
        {children}
      </body>
    </html>
  )
}
