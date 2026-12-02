import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { ecommerceApi } from '../api/ecommerce';
import { generateUUID } from '../utils/formatters';
import type { ShippingQuote } from '@/types/ecommerce';

export interface LocalCartItem {
  skuId: string;
  productId: string;
  slug: string;
  skuCode: string;
  title: string;
  coverUrl?: string;
  bindingType?: string;
  unitPrice: number;
  catalogPrice?: number;
  quantity: number;
  maxStock?: number;
  isEbook?: boolean;
}

interface CartState {
  sessionId: string;
  items: LocalCartItem[];
  isDrawerOpen: boolean;
  shippingZip: string;
  shippingQuotes: ShippingQuote[];
  selectedShipping: ShippingQuote | null;
  isLoading: boolean;
  error: string | null;

  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: Omit<LocalCartItem, 'quantity'> & { quantity?: number }, customerId?: string) => Promise<void>;
  updateQuantity: (skuId: string, quantity: number, customerId?: string) => Promise<void>;
  removeItem: (skuId: string, customerId?: string) => Promise<void>;
  clearCart: (customerId?: string) => Promise<void>;
  syncWithServer: (customerId?: string) => Promise<void>;
  calculateShipping: (zip: string, customerId?: string) => Promise<ShippingQuote[]>;
  selectShipping: (quote: ShippingQuote | null) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      sessionId: generateUUID(),
      items: [],
      isDrawerOpen: false,
      shippingZip: '',
      shippingQuotes: [],
      selectedShipping: null,
      isLoading: false,
      error: null,

      openDrawer: () => set({ isDrawerOpen: true }),
      closeDrawer: () => set({ isDrawerOpen: false }),

      addItem: async (incoming, customerId) => {
        const qtyToAdd = Math.max(1, incoming.quantity ?? 1);
        const { sessionId, items } = get();
        const existing = items.find((i) => i.skuId === incoming.skuId);
        const nextQty = existing
          ? Math.min(incoming.maxStock ?? existing.maxStock ?? 999, existing.quantity + qtyToAdd)
          : Math.min(incoming.maxStock ?? 999, qtyToAdd);

        const nextItems = existing
          ? items.map((i) =>
              i.skuId === incoming.skuId ? { ...i, ...incoming, quantity: nextQty } : i
            )
          : [...items, { ...incoming, quantity: nextQty }];

        set({ items: nextItems, isDrawerOpen: true, error: null });

        try {
          await ecommerceApi.addCartItem(incoming.skuId, qtyToAdd, sessionId, customerId);
        } catch {
          // Mantém item no estado local caso o backend esteja indisponível
        }
      },

      updateQuantity: async (skuId, quantity, customerId) => {
        const { sessionId, items } = get();
        if (quantity <= 0) {
          await get().removeItem(skuId, customerId);
          return;
        }
        const target = items.find((i) => i.skuId === skuId);
        const clamped = Math.min(target?.maxStock ?? 999, quantity);
        set({
          items: items.map((i) => (i.skuId === skuId ? { ...i, quantity: clamped } : i)),
          error: null,
        });

        try {
          await ecommerceApi.updateCartItem(skuId, clamped, sessionId, customerId);
        } catch {
          // Estado local preservado
        }
      },

      removeItem: async (skuId, customerId) => {
        const { sessionId, items } = get();
        const remaining = items.filter((i) => i.skuId !== skuId);
        set({
          items: remaining,
          shippingQuotes: remaining.length === 0 ? [] : get().shippingQuotes,
          selectedShipping: remaining.length === 0 ? null : get().selectedShipping,
          error: null,
        });

        try {
          await ecommerceApi.removeCartItem(skuId, sessionId, customerId);
        } catch {
          // Estado local preservado
        }
      },

      clearCart: async (customerId) => {
        const { sessionId } = get();
        set({
          items: [],
          shippingQuotes: [],
          selectedShipping: null,
          error: null,
        });
        try {
          await ecommerceApi.clearCart(sessionId, customerId);
        } catch {
          // Ignora falha de rede após limpar localmente
        }
      },

      syncWithServer: async (customerId) => {
        const { sessionId, items } = get();
        set({ isLoading: true, error: null });
        try {
          // Garante que o carrinho remoto espelhe os itens atuais
          for (const item of items) {
            await ecommerceApi.addCartItem(item.skuId, item.quantity, sessionId, customerId);
          }
          await ecommerceApi.getCart(sessionId, customerId);
        } catch {
          // Mantém fallback local
        } finally {
          set({ isLoading: false });
        }
      },

      calculateShipping: async (zip, customerId) => {
        const cleanZip = zip.replace(/\D/g, '');
        if (cleanZip.length !== 8) {
          set({ error: 'Informe um CEP válido com 8 dígitos.' });
          return [];
        }
        set({ isLoading: true, error: null, shippingZip: zip });
        try {
          const { sessionId, items } = get();
          // Garante que os itens locais existam na sessão do servidor antes de cotar frete
          const serverCart = await ecommerceApi.getCart(sessionId, customerId);
          if (serverCart.items.length === 0 && items.length > 0) {
            for (const item of items) {
              await ecommerceApi.addCartItem(item.skuId, item.quantity, sessionId, customerId);
            }
          }
          const quotes = await ecommerceApi.calculateShipping({
            destinationZip: cleanZip,
            sessionId,
            customerId,
          });
          const validQuotes = Array.isArray(quotes) ? quotes.filter((q) => q.available) : [];
          set({
            shippingQuotes: quotes,
            selectedShipping: validQuotes[0] || quotes[0] || null,
          });
          return quotes;
        } catch (err: unknown) {
          const msg =
            err && typeof err === 'object' && 'response' in err
              ? (err as { response?: { data?: { message?: string } } }).response?.data?.message ||
                'Falha ao calcular frete.'
              : 'Falha ao calcular frete.';
          set({ error: msg, shippingQuotes: [], selectedShipping: null });
          return [];
        } finally {
          set({ isLoading: false });
        }
      },

      selectShipping: (quote) => set({ selectedShipping: quote }),
    }),
    {
      name: 'livraria-cart-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        sessionId: state.sessionId,
        items: state.items,
        shippingZip: state.shippingZip,
        selectedShipping: state.selectedShipping,
      }),
    }
  )
);
