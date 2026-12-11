import type { Metadata } from 'next'
import { BoxProvider, Header } from '@/components/Shell'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Box Office — Find your night', template: '%s | Box Office' },
  description: 'Discover live music, art, and nights out. Book your next event with Box Office.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><BoxProvider><a className="skip" href="#main">Skip to content</a><Header /><main id="main">{children}</main></BoxProvider></body></html>
}
