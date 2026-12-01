import { apiClient } from './client';
import type { Category, Author, Publisher } from '@/types/catalog';

export const taxonomyApi = {
  // --- Categorias ---
  async listCategories(): Promise<Category[]> {
    const response = await apiClient.get<Category[]>('/api/v1/taxonomy/categories');
    return response.data;
  },

  async createCategory(data: Partial<Category>): Promise<Category> {
    const response = await apiClient.post<Category>('/api/v1/taxonomy/categories', data);
    return response.data;
  },

  async updateCategory(id: string, data: Partial<Category>): Promise<Category> {
    const response = await apiClient.put<Category>(`/api/v1/taxonomy/categories/${id}`, data);
    return response.data;
  },

  async deleteCategory(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/taxonomy/categories/${id}`);
  },

  // --- Autores ---
  async listAuthors(): Promise<Author[]> {
    const response = await apiClient.get<Author[]>('/api/v1/taxonomy/authors');
    return response.data;
  },

  async createAuthor(data: Partial<Author>): Promise<Author> {
    const response = await apiClient.post<Author>('/api/v1/taxonomy/authors', data);
    return response.data;
  },

  async updateAuthor(id: string, data: Partial<Author>): Promise<Author> {
    const response = await apiClient.put<Author>(`/api/v1/taxonomy/authors/${id}`, data);
    return response.data;
  },

  async deleteAuthor(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/taxonomy/authors/${id}`);
  },

  // --- Editoras ---
  async listPublishers(): Promise<Publisher[]> {
    const response = await apiClient.get<Publisher[]>('/api/v1/taxonomy/publishers');
    return response.data;
  },

  async createPublisher(data: Partial<Publisher>): Promise<Publisher> {
    const response = await apiClient.post<Publisher>('/api/v1/taxonomy/publishers', data);
    return response.data;
  },

  async updatePublisher(id: string, data: Partial<Publisher>): Promise<Publisher> {
    const response = await apiClient.put<Publisher>(`/api/v1/taxonomy/publishers/${id}`, data);
    return response.data;
  },

  async deletePublisher(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/taxonomy/publishers/${id}`);
  },
};
