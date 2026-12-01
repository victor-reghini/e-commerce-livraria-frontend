'use client';

import React, { useEffect } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';

export default function PdvLayout({ children }: { children: React.ReactNode }) {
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
      <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col select-none">
        {children}
      </div>
    </ProtectedRoute>
  );
}
