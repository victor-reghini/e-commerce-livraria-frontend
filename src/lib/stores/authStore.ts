import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { authApi } from '../api/auth';
import {
  setStoredTokens,
  clearStoredAuth,
  getStoredAccessToken,
  getStoredRefreshToken,
  getStoredBranchId,
  setStoredBranchId,
  getStoredTenantId,
  setStoredTenantId,
} from '../api/tokens';
import type { User, UserRole, LoginRequest } from '@/types/auth';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  activeBranchId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  // Actions
  login: (credentials: LoginRequest) => Promise<void>;
  logout: () => void;
  fetchProfile: () => Promise<User | null>;
  setUser: (user: User) => void;
  setActiveBranchId: (branchId: string) => void;
  hasRole: (roles: UserRole[]) => boolean;
  canAccessAdmin: () => boolean;
  canAccessPDV: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      // O estado inicial é igual no servidor e no navegador: o React o usa ao assumir o HTML
      // pronto. O que está guardado no aparelho só entra no `merge` abaixo.
      user: null,
      accessToken: null,
      refreshToken: null,
      activeBranchId: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,

      login: async (credentials: LoginRequest) => {
        set({ isLoading: true, error: null });
        try {
          const response = await authApi.login(credentials);
          setStoredTokens(response.accessToken, response.refreshToken);

          const user: User = response.user ?? {
            id: response.userId || '',
            name: response.name || '',
            email: response.email || credentials.email,
            role: response.role || 'CUSTOMER',
            tenantId: response.tenantId || getStoredTenantId(),
            permissions: response.permissions || [],
            allowedBranchIds: response.allowedBranchIds || [],
            active: true,
          };

          if (user.tenantId) {
            setStoredTenantId(user.tenantId);
          }

          const defaultBranch = user.allowedBranchIds?.[0] || null;
          if (defaultBranch) {
            setStoredBranchId(defaultBranch);
          }

          set({
            user,
            accessToken: response.accessToken,
            refreshToken: response.refreshToken,
            activeBranchId: defaultBranch,
            isAuthenticated: true,
            isLoading: false,
          });
        } catch (err: unknown) {
          clearStoredAuth();
          const message =
            err && typeof err === 'object' && 'response' in err
              ? // @ts-expect-error axios response parsing
                err.response?.data?.message || 'Credenciais inválidas. Verifique seu e-mail e senha.'
              : 'Erro ao conectar com o servidor.';
          set({
            error: message,
            isLoading: false,
            isAuthenticated: false,
            user: null,
            accessToken: null,
            refreshToken: null,
          });
          throw new Error(message);
        }
      },

      logout: () => {
        const accessToken = getStoredAccessToken();
        if (accessToken) {
          authApi.logout(accessToken);
        }
        clearStoredAuth();
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
          activeBranchId: null,
          error: null,
        });
        if (typeof window !== 'undefined') {
          window.location.href = '/login';
        }
      },

      fetchProfile: async () => {
        if (!getStoredAccessToken()) return null;
        // Com o usuário já conhecido, atualiza sem desmontar a tela aberta
        if (!get().user) set({ isLoading: true });
        try {
          const profile = await authApi.getProfile();
          const currentUser = get().user;
          const branchIds = profile.companyIds ?? profile.allowedBranchIds ?? [];
          const normalizedUser: User = {
            ...profile,
            id: profile.id || (profile as unknown as { userId?: string }).userId || '',
            permissions: profile.permissions ?? currentUser?.permissions ?? [],
            companyIds: branchIds,
            allowedBranchIds: branchIds,
          };
          set({ user: normalizedUser, isAuthenticated: true, isLoading: false });
          return normalizedUser;
        } catch (err: unknown) {
          const status =
            err && typeof err === 'object' && 'response' in err
              ? (err as { response?: { status?: number } }).response?.status
              : undefined;
          if (status === 401 || status === 403) {
            clearStoredAuth();
            set({
              user: null,
              accessToken: null,
              refreshToken: null,
              isAuthenticated: false,
              isLoading: false,
            });
          } else {
            set({ isLoading: false });
          }
          return null;
        }
      },

      setUser: (user: User) => {
        set({ user });
      },

      setActiveBranchId: (branchId: string) => {
        setStoredBranchId(branchId);
        set({ activeBranchId: branchId });
      },

      hasRole: (roles: UserRole[]) => {
        const currentUser = get().user;
        if (!currentUser) return false;
        return roles.includes(currentUser.role);
      },

      canAccessAdmin: () => {
        const currentUser = get().user;
        if (!currentUser) return false;
        return ['SUPER_ADMIN', 'TENANT_ADMIN', 'STORE_MANAGER'].includes(currentUser.role);
      },

      canAccessPDV: () => {
        const currentUser = get().user;
        if (!currentUser) return false;
        return ['SUPER_ADMIN', 'TENANT_ADMIN', 'STORE_MANAGER', 'ATTENDANT'].includes(
          currentUser.role
        );
      },
    }),
    {
      name: 'ecommerce_auth_storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        activeBranchId: state.activeBranchId,
        isAuthenticated: state.isAuthenticated,
      }),
      merge: (persisted, current) => ({
        ...current,
        accessToken: getStoredAccessToken(),
        refreshToken: getStoredRefreshToken(),
        activeBranchId: getStoredBranchId(),
        isAuthenticated: !!getStoredAccessToken(),
        ...(persisted as Partial<AuthState> | undefined),
      }),
    }
  )
);

