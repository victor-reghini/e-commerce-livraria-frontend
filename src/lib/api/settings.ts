import { apiClient } from './client';
import type {
  AssetUploadResponse,
  PublicStoreConfig,
  StoreBanner,
  TenantConfigResponse,
  TenantSettingsMap,
} from '@/types/settings';

export interface UpdateCurrentTenantPayload {
  name?: string;
  tradeName?: string;
  cnpj?: string;
  email?: string;
  phone?: string;
  settings?: Partial<TenantSettingsMap>;
}

export const settingsApi = {
  async getCurrentTenant(): Promise<TenantConfigResponse> {
    const response = await apiClient.get<TenantConfigResponse>('/api/v1/tenants/current');
    return response.data;
  },

  async updateCurrentTenant(payload: UpdateCurrentTenantPayload): Promise<TenantConfigResponse> {
    const response = await apiClient.put<TenantConfigResponse>('/api/v1/tenants/current', payload);
    return response.data;
  },

  async generateAssetUploadUrl(
    folder: 'branding' | 'banners',
    fileName: string,
    contentType: string
  ): Promise<AssetUploadResponse> {
    const response = await apiClient.post<AssetUploadResponse>(
      '/api/v1/tenants/current/upload-asset-url',
      null,
      {
        params: { folder, fileName, contentType },
      }
    );
    return response.data;
  },

  async uploadAssetFile(
    folder: 'branding' | 'banners',
    file: File
  ): Promise<{ publicUrl: string; s3Key: string }> {
    const contentType = file.type || 'image/png';
    const presigned = await this.generateAssetUploadUrl(folder, file.name, contentType);

    const uploadRes = await fetch(presigned.uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
      },
      body: file,
    });

    if (!uploadRes.ok) {
      throw new Error(`Falha no upload do arquivo (HTTP ${uploadRes.status}).`);
    }

    return {
      publicUrl: presigned.publicUrl,
      s3Key: presigned.s3Key,
    };
  },

  async getPublicStoreBanners(): Promise<StoreBanner[]> {
    const response = await apiClient.get<StoreBanner[]>('/api/v1/store/banners');
    return Array.isArray(response.data) ? response.data : [];
  },

  async getPublicStoreConfig(): Promise<PublicStoreConfig> {
    const response = await apiClient.get<PublicStoreConfig>('/api/v1/store/config');
    return response.data;
  },
};
