import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Sansita, Nunito_Sans, Lora } from 'next/font/google'
import './globals.css'

const sansita = Sansita({
  subsets: ['latin'],
  weight: ['700', '800', '900'],
  style: ['normal', 'italic'],
  variable: '--font-sansita-loaded',
  display: 'swap',
})

const nunitoSans = Nunito_Sans({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-nunito-loaded',
  display: 'swap',
})

const lora = Lora({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-clarkson-loaded',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'L’Heure Corail — A Love Letter on Blush Paper | Intimate Character Salon',
  description:
    'An intimate, editorial roleplay salon across eight living female archetypes. Configure scenarios, roleplay intensity, and long-term memories on warm blush paper.',
  generator: 'v0.app',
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

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#fce1e3',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`${sansita.variable} ${nunitoSans.variable} ${lora.variable} light`}
    >
      <body className="antialiased selection:bg-[#db404f] selection:text-[#ffffff]">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
