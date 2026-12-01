export type UserRole =
  | 'SUPER_ADMIN'
  | 'TENANT_ADMIN'
  | 'STORE_MANAGER'
  | 'ATTENDANT'
  | 'CUSTOMER';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  tenantId: string;
  permissions?: string[];
  companyIds?: string[];
  allowedBranchIds?: string[];
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
  tokenType?: string;
  expiresIn?: number;
  expiresInSeconds?: number;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn?: number;
  expiresInSeconds?: number;
  userId?: string;
  tenantId?: string;
  name?: string;
  email?: string;
  role?: UserRole;
  permissions?: string[];
  allowedBranchIds?: string[];
  user?: User;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface RefreshTokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn?: number;
  expiresInSeconds?: number;
}

export interface TenantInfo {
  id?: string;
  tenantId?: string;
  name: string;
  tradeName?: string;
  slug: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  visualSettings?: {
    primary_color?: string;
    secondary_color?: string;
    [key: string]: unknown;
  };
  cnpj?: string;
  active?: boolean;
}

export interface Branch {
  id: string;
  tenantId: string;
  name: string;
  tradeName?: string;
  cnpj: string;
  ie?: string;
  headquarters?: boolean;
  isHeadquarters?: boolean;
  active: boolean;
}

