import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Portal do Investidor | VA Construções',
  description: 'Acompanhe suas operações de antecipação de recebíveis',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  )
}
