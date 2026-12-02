import { apiClient } from './client';
import type { Product } from '@/types/catalog';
import type {
  CartResponse,
  CheckoutRequest,
  Order,
  ShippingQuote,
} from '@/types/ecommerce';

export const ecommerceApi = {
  // --- Catálogo Público / Storefront ---
  async listStoreProducts(params?: {
    query?: string;
    categoryId?: string;
    publisherId?: string;
    page?: number;
    size?: number;
  }): Promise<Product[]> {
    const response = await apiClient.get<Product[]>('/api/v1/store/products', {
      params: {
        query: params?.query ?? '',
        ...(params?.categoryId ? { categoryId: params.categoryId } : {}),
        ...(params?.publisherId ? { publisherId: params.publisherId } : {}),
        page: params?.page ?? 0,
        size: params?.size ?? 24,
      },
    });
    return response.data;
  },

  async getStoreProductBySlug(slug: string): Promise<Product> {
    const response = await apiClient.get<Product>(`/api/v1/store/products/${slug}`);
    return response.data;
  },

  async searchStoreAutocomplete(q: string, limit = 6): Promise<Product[]> {
    const response = await apiClient.get<Product[]>('/api/v1/store/search', {
      params: { q, limit },
    });
    return response.data;
  },

  // --- Carrinho ---
  async getCart(sessionId: string, customerId?: string): Promise<CartResponse> {
    const response = await apiClient.get<CartResponse>('/api/v1/ecommerce/cart', {
      params: { sessionId, ...(customerId ? { customerId } : {}) },
    });
    return response.data;
  },

  async addCartItem(
    skuId: string,
    quantity: number,
    sessionId: string,
    customerId?: string
  ): Promise<CartResponse> {
    const response = await apiClient.post<CartResponse>(
      '/api/v1/ecommerce/cart/items',
      { skuId, quantity },
      { params: { sessionId, ...(customerId ? { customerId } : {}) } }
    );
    return response.data;
  },

  async updateCartItem(
    skuId: string,
    quantity: number,
    sessionId: string,
    customerId?: string
  ): Promise<CartResponse> {
    const response = await apiClient.put<CartResponse>(
      `/api/v1/ecommerce/cart/items/${skuId}`,
      { quantity },
      { params: { sessionId, ...(customerId ? { customerId } : {}) } }
    );
    return response.data;
  },

  async removeCartItem(
    skuId: string,
    sessionId: string,
    customerId?: string
  ): Promise<CartResponse> {
    const response = await apiClient.delete<CartResponse>(
      `/api/v1/ecommerce/cart/items/${skuId}`,
      { params: { sessionId, ...(customerId ? { customerId } : {}) } }
    );
    return response.data;
  },

  async clearCart(sessionId: string, customerId?: string): Promise<void> {
    await apiClient.delete('/api/v1/ecommerce/cart', {
      params: { sessionId, ...(customerId ? { customerId } : {}) },
    });
  },

  // --- Frete & Checkout ---
  async calculateShipping(payload: {
    destinationZip: string;
    sessionId?: string;
    customerId?: string;
  }): Promise<ShippingQuote[]> {
    const response = await apiClient.post<ShippingQuote[]>(
      '/api/v1/ecommerce/shipping/calculate',
      payload
    );
    return response.data;
  },

  async checkout(payload: CheckoutRequest): Promise<Order> {
    const response = await apiClient.post<Order>('/api/v1/ecommerce/checkout', payload);
    return response.data;
  },

  // --- Pedidos ---
  async listOrders(page = 0, size = 30): Promise<Order[]> {
    const response = await apiClient.get<Order[]>('/api/v1/ecommerce/orders', {
      params: { page, size },
    });
    return response.data;
  },

  async getOrder(id: string): Promise<Order> {
    const response = await apiClient.get<Order>(`/api/v1/ecommerce/orders/${id}`);
    return response.data;
  },

  async shipOrder(
    id: string,
    payload: { trackingCode: string; trackingUrl?: string }
  ): Promise<Order> {
    const response = await apiClient.post<Order>(
      `/api/v1/ecommerce/orders/${id}/ship`,
      payload
    );
    return response.data;
  },

  async deliverOrder(id: string): Promise<Order> {
    const response = await apiClient.post<Order>(`/api/v1/ecommerce/orders/${id}/deliver`);
    return response.data;
  },

  async cancelOrder(id: string, reason: string): Promise<Order> {
    const response = await apiClient.post<Order>(`/api/v1/ecommerce/orders/${id}/cancel`, {
      reason,
    });
    return response.data;
  },

  async generateOrderBoleto(
    id: string,
    payload: { dueDays?: number; dueDate?: string }
  ): Promise<Order> {
    const response = await apiClient.post<Order>(`/api/v1/ecommerce/orders/${id}/boleto`, payload);
    return response.data;
  },

  async confirmOrderPayment(id: string, transactionId?: string): Promise<Order> {
    const response = await apiClient.post<Order>(
      `/api/v1/ecommerce/orders/${id}/confirm-payment`,
      transactionId ? { transactionId } : {}
    );
    return response.data;
  },
};
