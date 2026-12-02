'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/stores/authStore';
import { getStoredAccessToken, clearStoredAuth } from '@/lib/api/tokens';
import type { UserRole } from '@/types/auth';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  requireAdmin?: boolean;
  requirePDV?: boolean;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  requireAdmin,
  requirePDV,
}: ProtectedRouteProps) {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuthStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const hasToken = mounted && Boolean(getStoredAccessToken());

  useEffect(() => {
    if (!mounted || isLoading) return;

    if (!isAuthenticated || !getStoredAccessToken()) {
      clearStoredAuth();
      useAuthStore.setState({
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
        isLoading: false,
      });
      router.replace('/login');
      return;
    }

    if (user) {
      if (allowedRoles && !allowedRoles.includes(user.role)) {
        router.replace('/unauthorized');
        return;
      }

      if (requireAdmin && !['SUPER_ADMIN', 'TENANT_ADMIN', 'STORE_MANAGER'].includes(user.role)) {
        router.replace('/unauthorized');
        return;
      }

      if (
        requirePDV &&
        !['SUPER_ADMIN', 'TENANT_ADMIN', 'STORE_MANAGER', 'ATTENDANT'].includes(user.role)
      ) {
        router.replace('/unauthorized');
      }
    }
  }, [mounted, isLoading, isAuthenticated, user, allowedRoles, requireAdmin, requirePDV, router]);

  if (!mounted || isLoading || !isAuthenticated || !hasToken) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          <p className="text-sm text-muted-foreground">Verificando credenciais...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

