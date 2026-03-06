import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'LabWall Dashboard',
  description: 'Control your lab orchestration from one place',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.className} min-h-screen bg-neutral-950`}>
        {/* Background gradient effects */}
        <div className="fixed inset-0 z-[-1] h-full w-full bg-[#030712] items-center px-5 py-24 [background:radial-gradient(125%_125%_at_50%_10%,#000_40%,#1e3a8a_100%)]"></div>
        {children}
      </body>
    </html>
  )
}
