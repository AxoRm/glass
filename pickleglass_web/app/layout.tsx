import './globals.css'
import ClientLayout from '@/components/ClientLayout'

export const metadata = {
  title: 'Glass · Library',
  description: 'Manage instructions and conversations in Glass.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        <ClientLayout>
          {children}
        </ClientLayout>
      </body>
    </html>
  )
}
