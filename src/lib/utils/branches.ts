import type { User } from '@/types/auth';

/**
 * Mesma regra da API: administradores e quem não tem filial marcada operam todas; os demais, só as marcadas.
 */
export function canOperateBranch(user: User | null, branchId: string): boolean {
  const branchIds = user?.companyIds ?? user?.allowedBranchIds ?? [];
  if (!user || branchIds.length === 0) return true;
  if (user.role === 'SUPER_ADMIN' || user.role === 'TENANT_ADMIN') return true;
  return branchIds.includes(branchId);
}
