'use client';

import React, { useEffect, useLayoutEffect } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { applyPdvTheme, getPdvTheme } from '@/lib/utils/pdvTheme';

export default function PdvLayout({ children }: { children: React.ReactNode }) {
  // Chegando por um link do painel, o script do <head> não roda; ao sair, o tema não vai junto
  useLayoutEffect(() => {
    applyPdvTheme(getPdvTheme());
    return () => applyPdvTheme('light');
  }, []);

  useEffect(() => {
    if (
      process.env.NODE_ENV === 'production' &&
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator
    ) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  return (
    <ProtectedRoute requirePDV>
      {/* Estas cores do tema são iguais nos dois modos: halo do foco, texto de exemplo e botão secundário */}
      <div className="min-h-screen bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 flex flex-col select-none [--background:#f8fafc] [--muted-foreground:#64748b] [--secondary:#f1f5f9] [--secondary-foreground:#0f172a]">
        {children}
      </div>
    </ProtectedRoute>
  );
}
