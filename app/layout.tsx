import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Besley, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google'
import './globals.css'
import { ChatWidgetWrapper } from '@/components/ChatWidgetWrapper'
import { CLIMORA_ASSETS, CLIMORA_BRAND } from '@/lib/branding'

const besley = Besley({ subsets: ['latin'], variable: '--font-besley' })
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta' })
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains' })

export const metadata: Metadata = {
  title: CLIMORA_BRAND.browserTitle,
  description: CLIMORA_BRAND.description,
  applicationName: CLIMORA_BRAND.name,
  appleWebApp: {
    capable: true,
    title: CLIMORA_BRAND.name,
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      {
        url: CLIMORA_ASSETS.icons.icon16,
        sizes: '16x16',
        type: 'image/png',
      },
      {
        url: CLIMORA_ASSETS.icons.icon32,
        sizes: '32x32',
        type: 'image/png',
      },
      {
        url: CLIMORA_ASSETS.icons.icon48,
        sizes: '48x48',
        type: 'image/png',
      },
      {
        url: '/favicon.ico',
        sizes: 'any',
      },
    ],
    shortcut: CLIMORA_ASSETS.icons.favicon,
    apple: [
      {
        url: CLIMORA_ASSETS.icons.appleTouchIcon,
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  },
  openGraph: {
    title: CLIMORA_BRAND.browserTitle,
    description: CLIMORA_BRAND.description,
    siteName: CLIMORA_BRAND.name,
    type: 'website',
    images: [
      {
        url: CLIMORA_ASSETS.icons.ogImage,
        width: 1200,
        height: 630,
        alt: CLIMORA_BRAND.fullTitle,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: CLIMORA_BRAND.browserTitle,
    description: CLIMORA_BRAND.description,
    images: [CLIMORA_ASSETS.icons.ogImage],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light',
  themeColor: '#F4F1DE',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${besley.variable} ${jakarta.variable} ${jetbrains.variable}`}>
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&family=Playfair+Display:wght@600&family=Inter:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased bg-[#F4F1DE] text-[#3D405B]">
        {children}
        <ChatWidgetWrapper />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
