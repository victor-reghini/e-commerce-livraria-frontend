export interface StoreBanner {
  id: string;
  title?: string;
  subtitle?: string;
  badgeText?: string;
  ctaLabel?: string;
  ctaHref?: string;
  imageUrl?: string;
  backgroundColor?: string;
  textColor?: string;
  active: boolean;
  displayOrder: number;
  startsAt?: string;
  endsAt?: string;
}

export interface ShippingSettings {
  originZip: string;
  correiosEnabled: boolean;
  correiosEnvironment: 'homologation' | 'production';
  correiosUsername?: string;
  correiosAccessCode?: string;
  hasCorreiosAccessCode?: boolean;
  correiosContract?: string;
  correiosPostageCard?: string;
  correiosSedexEnabled: boolean;
  correiosPacEnabled: boolean;
  correiosImpressoEnabled: boolean;
  melhorEnvioEnabled: boolean;
  melhorEnvioToken?: string;
  hasMelhorEnvioToken?: boolean;
  pickupEnabled: boolean;
  pickupInstructions?: string;
  freeShippingThreshold: number;
  extraDays: number;
  handlingFee: number;
  defaultWeightGrams: number;
  defaultHeightCm: number;
  defaultWidthCm: number;
  defaultLengthCm: number;
}

export interface PagarmeSettings {
  enabled: boolean;
  environment: 'sandbox' | 'production';
  publicKey?: string;
  apiKey?: string;
  hasApiKey?: boolean;
  /** Só no envio: apaga a chave guardada (campo em branco significa manter). */
  removeApiKey?: boolean;
  apiKeyPreview?: string;
  webhookSecret?: string;
  hasWebhookSecret?: boolean;
  statementDescriptor?: string;
  pixEnabled: boolean;
  pixExpirationMinutes: number;
  creditCardEnabled: boolean;
  maxInstallments: number;
  interestFreeInstallments: number;
  boletoEnabled: boolean;
  boletoDueDays: number;
  boletoInstructions?: string;
}

export interface StoreBrandingSettings {
  logoUrl?: string;
  primaryColor: string;
  secondaryColor?: string;
  tagline?: string;
  topBarMessage?: string;
  supportEmail?: string;
  supportPhone?: string;
  whatsappNumber?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  address?: string;
  footerText?: string;
}

export interface TenantSettingsMap {
  logoUrl?: string;
  logo_url?: string;
  primaryColor?: string;
  primary_color?: string;
  secondaryColor?: string;
  secondary_color?: string;
  tagline?: string;
  topBarMessage?: string;
  freeShippingThreshold?: number;
  supportEmail?: string;
  supportPhone?: string;
  whatsappNumber?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  address?: string;
  footerText?: string;
  shipping?: Partial<ShippingSettings>;
  pagarme?: Partial<PagarmeSettings>;
  banners?: StoreBanner[];
  [key: string]: unknown;
}

export interface TenantConfigResponse {
  id: string;
  slug: string;
  name: string;
  tradeName?: string | null;
  cnpj?: string | null;
  email: string;
  phone?: string | null;
  status: string;
  settings: TenantSettingsMap;
  createdAt?: string;
  updatedAt?: string;
}

export interface AssetUploadResponse {
  uploadUrl: string;
  s3Key: string;
  publicUrl: string;
  expiresInSeconds: number;
}

/** SIMULADO: nada é cobrado. SANDBOX: Pagar.me com chave de teste. INDISPONIVEL: a loja não cobra. */
export type PaymentMode = 'SIMULADO' | 'SANDBOX' | 'PRODUCAO' | 'INDISPONIVEL';

export interface PublicStoreConfig {
  tenantId: string;
  name: string;
  tradeName?: string | null;
  slug: string;
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  tagline?: string;
  topBarMessage?: string;
  supportEmail?: string;
  supportPhone?: string;
  whatsappNumber?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  address?: string;
  footerText?: string;
  freeShippingThreshold?: number;
  paymentOptions?: {
    pixEnabled: boolean;
    creditCardEnabled: boolean;
    maxInstallments: number;
    interestFreeInstallments: number;
    boletoEnabled: boolean;
    publicKey?: string;
    mode?: PaymentMode;
  };
  banners: StoreBanner[];
}
