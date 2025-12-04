import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Bedrock AI Studio',
  description: 'A powerful Generative AI application powered by AWS Bedrock',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="animated-gradient noise-overlay">
        {children}
      </body>
    </html>
  )
}
