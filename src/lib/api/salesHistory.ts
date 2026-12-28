import { apiClient } from './client';
import type {
  FinancialPaymentStatus,
  OrderChannelType,
  Period,
  SalesHistoryPage,
  ShippingLifecycleStatus,
} from '@/types/history';

export interface SalesHistoryFilter extends Period {
  channel?: OrderChannelType;
  shippingStatus?: ShippingLifecycleStatus;
  paymentStatus?: FinancialPaymentStatus;
  query?: string;
}

export const salesHistoryApi = {
  /** Pedidos da loja, orçamentos, balcão e eventos, já filtrados pelas permissões e filiais do usuário. */
  async search(filter: SalesHistoryFilter, page: number, size: number): Promise<SalesHistoryPage> {
    const { data } = await apiClient.get<SalesHistoryPage>('/api/v1/sales-history', {
      params: { ...filter, page, size },
    });
    return data;
  },
};
