import type { Metadata } from 'next';
import './globals.css';
import { Providers } from '@/components/providers';
import { PDV_THEME_SCRIPT } from '@/lib/utils/pdvTheme';

export const metadata: Metadata = {
  title: 'Ecossistema Livraria Multi-Tenant',
  description: 'Plataforma de E-Commerce, PDV Offline-First e Gestão para Livrarias',
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PDV_THEME_SCRIPT }} />
      </head>
      <body suppressHydrationWarning className="antialiased selection:bg-primary/20 selection:text-primary">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

