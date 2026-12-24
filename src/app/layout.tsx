import type { Metadata } from 'next'
import { ThemeProvider } from 'next-themes'
import Link from 'next/link'
import { TicketIcon } from '@heroicons/react/24/outline'
import ThemeToggle from '@/components/theme-toggle'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Party Tickets', template: '%s | Party Tickets' },
  description: 'Find events and book tickets',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col font-sans">
        <ThemeProvider attribute="class">
          <header className="bg-white shadow-sm dark:bg-gray-800">
            <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
              <Link href="/" className="flex items-center gap-2 text-lg font-bold">
                <TicketIcon className="h-7 w-7 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                Party Tickets
              </Link>
              <ThemeToggle />
            </nav>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">{children}</main>
        </ThemeProvider>
      </body>
    </html>
  )
}
