import type { Metadata } from 'next'
import { Manrope } from 'next/font/google'

import { AuthGuard } from '@/components/auth-guard'
import { ThemeToaster } from '@/components/ui/feedback/theme-toaster'

import { SITE_NAME } from '@/constants/seo.constants'

import { AppProviders } from './app-providers'
import './globals.css'

const manrope = Manrope({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-manrope',
  display: 'swap'
})

export const metadata: Metadata = {
  title: {
    default: SITE_NAME,
    template: `%s | ${SITE_NAME}`
  },
  description: 'Web app for financial accountin',
  icons: {
    icon: '/icon.png',
    shortcut: '/icon.png',
    apple: '/icon.png'
  }
}

// suppressHydrationWarning needed because next-themes injects a class on <html> before hydration
export default function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      suppressHydrationWarning
      lang="ru"
      className={manrope.variable}
    >
      <body className="antialiased">
        <AppProviders>
          <AuthGuard>{children}</AuthGuard>
          <ThemeToaster />
        </AppProviders>
      </body>
    </html>
  )
}
