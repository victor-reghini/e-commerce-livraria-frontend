import { apiClient } from './client';
import type { Product } from '@/types/catalog';
import type {
  CartResponse,
  CheckoutRequest,
  EmailResult,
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

  /** Todo o catálogo ativo do filtro: busca página por página até a última. */
  async listAllStoreProducts(params?: { query?: string; categoryId?: string }): Promise<Product[]> {
    const size = 500;
    const byId = new Map<string, Product>(); // um título alterado durante a busca pode repetir o produto em duas páginas
    for (let page = 0; ; page += 1) {
      const list = await ecommerceApi.listStoreProducts({ ...params, page, size });
      list.forEach((p) => byId.set(p.id, p));
      if (list.length < size) return [...byId.values()];
    }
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

  // --- Carrinho (o dono é o usuário do token; sem login, é o carrinho da sessão) ---
  async getCart(sessionId: string): Promise<CartResponse> {
    const response = await apiClient.get<CartResponse>('/api/v1/ecommerce/cart', {
      params: { sessionId },
    });
    return response.data;
  },

  async addCartItem(
    skuId: string,
    quantity: number,
    sessionId: string
  ): Promise<CartResponse> {
    const response = await apiClient.post<CartResponse>(
      '/api/v1/ecommerce/cart/items',
      { skuId, quantity },
      { params: { sessionId } }
    );
    return response.data;
  },

  async updateCartItem(
    skuId: string,
    quantity: number,
    sessionId: string
  ): Promise<CartResponse> {
    const response = await apiClient.put<CartResponse>(
      `/api/v1/ecommerce/cart/items/${skuId}`,
      { quantity },
      { params: { sessionId } }
    );
    return response.data;
  },

  async removeCartItem(
    skuId: string,
    sessionId: string
  ): Promise<CartResponse> {
    const response = await apiClient.delete<CartResponse>(
      `/api/v1/ecommerce/cart/items/${skuId}`,
      { params: { sessionId } }
    );
    return response.data;
  },

  async clearCart(sessionId: string): Promise<void> {
    await apiClient.delete('/api/v1/ecommerce/cart', {
      params: { sessionId },
    });
  },

  // --- Frete & Checkout ---
  async calculateShipping(payload: {
    destinationZip: string;
    sessionId?: string;
  }): Promise<ShippingQuote[]> {
    const response = await apiClient.post<ShippingQuote[]>(
      '/api/v1/ecommerce/shipping/calculate',
      payload
    );
    return response.data;
  },

  async checkout(payload: CheckoutRequest): Promise<Order> {
    // O Pagar.me pode demorar e a API confere antes de responder: desistir cedo esconderia uma compra feita
    const response = await apiClient.post<Order>('/api/v1/ecommerce/checkout', payload, {
      timeout: 120000,
    });
    return response.data;
  },

  // --- Pedidos ---
  /** Todos os pedidos de quem está logado, inclusive para usuários da equipe. */
  async listMyOrders(): Promise<Order[]> {
    const response = await apiClient.get<Order[]>('/api/v1/ecommerce/orders', { params: { mine: true } });
    return response.data;
  },

  async getOrder(id: string): Promise<Order> {
    const response = await apiClient.get<Order>(`/api/v1/ecommerce/orders/${id}`);
    return response.data;
  },

  async sendBoletoEmail(id: string): Promise<EmailResult> {
    const response = await apiClient.post<EmailResult>(`/api/v1/ecommerce/orders/${id}/boleto-email`);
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

  /** @param refundedOutside o dinheiro já foi devolvido por fora: cancela sem estornar no Pagar.me. */
  async cancelOrder(id: string, reason: string, refundedOutside = false): Promise<Order> {
    const response = await apiClient.post<Order>(
      `/api/v1/ecommerce/orders/${id}/cancel`,
      { reason, refundedOutside },
      { timeout: 90000 }
    );
    return response.data;
  },

  async generateOrderBoleto(
    id: string,
    payload: { dueDays?: number; dueDate?: string }
  ): Promise<Order> {
    const response = await apiClient.post<Order>(
      `/api/v1/ecommerce/orders/${id}/boleto`,
      payload,
      { timeout: 90000 }
    );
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
