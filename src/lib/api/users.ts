import { apiClient } from './client';
import type { User } from '@/types/auth';

export interface CreateUserData {
  name: string;
  email: string;
  password: string;
  role: User['role'];
  companyIds?: string[];
}

export interface UpdateUserData {
  name: string;
  email: string;
  role: User['role'];
}

export interface ChangePasswordData {
  oldPassword: string;
  newPassword: string;
}

export const usersApi = {
  async listUsers(): Promise<User[]> {
    const response = await apiClient.get<User[]>('/api/v1/users');
    return response.data;
  },

  async getUserById(id: string): Promise<User> {
    const response = await apiClient.get<User>(`/api/v1/users/${id}`);
    return response.data;
  },

  async createUser(data: CreateUserData): Promise<User> {
    const response = await apiClient.post<User>('/api/v1/users', data);
    return response.data;
  },

  async updateUser(id: string, data: UpdateUserData): Promise<User> {
    const response = await apiClient.put<User>(`/api/v1/users/${id}`, data);
    return response.data;
  },

  async assignCompanies(id: string, companyIds: string[]): Promise<User> {
    const response = await apiClient.post<User>(`/api/v1/users/${id}/companies`, companyIds);
    return response.data;
  },

  async toggleStatus(id: string, active: boolean): Promise<void> {
    await apiClient.patch(`/api/v1/users/${id}/status`, null, {
      params: { active },
    });
  },

  async changePassword(id: string, data: ChangePasswordData): Promise<void> {
    await apiClient.post(`/api/v1/users/${id}/change-password`, data);
  },
};
