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

/**
 * Deixa o carrinho do servidor igual ao que o cliente vê na tela. É ele que vale na cotação de frete e na cobrança:
 * por isso define as quantidades (não soma) e remove o que não está na tela, e qualquer falha é repassada a quem chamou.
 */
async function mirrorCartOnServer(sessionId: string, items: Pick<LocalCartItem, 'skuId' | 'quantity'>[]): Promise<void> {
  const remote = await ecommerceApi.getCart(sessionId);
  const wanted = new Set(items.map((i) => i.skuId));
  for (const r of remote.items) {
    if (!wanted.has(r.skuId)) await ecommerceApi.removeCartItem(r.skuId, sessionId);
  }
  const remoteQty = new Map(remote.items.map((r) => [r.skuId, r.quantity]));
  for (const item of items) {
    const current = remoteQty.get(item.skuId);
    if (current === undefined) await ecommerceApi.addCartItem(item.skuId, item.quantity, sessionId);
    else if (current !== item.quantity) await ecommerceApi.updateCartItem(item.skuId, item.quantity, sessionId);
  }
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
  addItem: (item: Omit<LocalCartItem, 'quantity'> & { quantity?: number }) => Promise<void>;
  updateQuantity: (skuId: string, quantity: number) => Promise<void>;
  removeItem: (skuId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  /** Iguala o carrinho do servidor ao da tela; lança erro se não conseguir (não finalize a compra nesse caso). */
  syncWithServer: () => Promise<void>;
  /** previewSkuId: inclui 1 unidade desse SKU na cotação (página do produto) sem colocá-lo no carrinho da tela. */
  calculateShipping: (zip: string, previewSkuId?: string) => Promise<ShippingQuote[]>;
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

      addItem: async (incoming) => {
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
          await ecommerceApi.addCartItem(incoming.skuId, qtyToAdd, sessionId);
        } catch {
          // Mantém item no estado local caso o backend esteja indisponível
        }
      },

      updateQuantity: async (skuId, quantity) => {
        const { sessionId, items } = get();
        if (quantity <= 0) {
          await get().removeItem(skuId);
          return;
        }
        const target = items.find((i) => i.skuId === skuId);
        const clamped = Math.min(target?.maxStock ?? 999, quantity);
        set({
          items: items.map((i) => (i.skuId === skuId ? { ...i, quantity: clamped } : i)),
          error: null,
        });

        try {
          await ecommerceApi.updateCartItem(skuId, clamped, sessionId);
        } catch {
          // Estado local preservado
        }
      },

      removeItem: async (skuId) => {
        const { sessionId, items } = get();
        const remaining = items.filter((i) => i.skuId !== skuId);
        set({
          items: remaining,
          shippingQuotes: remaining.length === 0 ? [] : get().shippingQuotes,
          selectedShipping: remaining.length === 0 ? null : get().selectedShipping,
          error: null,
        });

        try {
          await ecommerceApi.removeCartItem(skuId, sessionId);
        } catch {
          // Estado local preservado
        }
      },

      clearCart: async () => {
        const { sessionId } = get();
        set({
          items: [],
          shippingQuotes: [],
          selectedShipping: null,
          error: null,
        });
        try {
          await ecommerceApi.clearCart(sessionId);
        } catch {
          // Ignora falha de rede após limpar localmente
        }
      },

      syncWithServer: async () => {
        const { sessionId, items } = get();
        set({ isLoading: true, error: null });
        try {
          await mirrorCartOnServer(sessionId, items);
        } finally {
          set({ isLoading: false });
        }
      },

      calculateShipping: async (zip, previewSkuId) => {
        const cleanZip = zip.replace(/\D/g, '');
        if (cleanZip.length !== 8) {
          set({ error: 'Informe um CEP válido com 8 dígitos.' });
          return [];
        }
        set({ isLoading: true, error: null, shippingZip: zip });
        try {
          const { sessionId, items } = get();
          const preview =
            previewSkuId && !items.some((i) => i.skuId === previewSkuId)
              ? [{ skuId: previewSkuId, quantity: 1 }]
              : [];
          await mirrorCartOnServer(sessionId, [...items, ...preview]);
          const quotes = await ecommerceApi.calculateShipping({
            destinationZip: cleanZip,
            sessionId,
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
