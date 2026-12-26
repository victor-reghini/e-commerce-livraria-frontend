import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { ecommerceApi } from '../api/ecommerce';
import { generateUUID } from '../utils/formatters';
import type { CartResponse, ShippingQuote } from '@/types/ecommerce';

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
async function mirrorCartOnServer(sessionId: string, items: Pick<LocalCartItem, 'skuId' | 'quantity'>[]): Promise<CartResponse> {
  let remote = await ecommerceApi.getCart(sessionId);
  const wanted = new Set(items.map((i) => i.skuId));
  for (const r of remote.items) {
    if (!wanted.has(r.skuId)) remote = await ecommerceApi.removeCartItem(r.skuId, sessionId);
  }
  const remoteQty = new Map(remote.items.map((r) => [r.skuId, r.quantity]));
  for (const item of items) {
    const current = remoteQty.get(item.skuId);
    if (current === undefined) remote = await ecommerceApi.addCartItem(item.skuId, item.quantity, sessionId);
    else if (current !== item.quantity) remote = await ecommerceApi.updateCartItem(item.skuId, item.quantity, sessionId);
  }
  return remote;
}

// Uma alteração por vez no carrinho do servidor: em paralelo, uma soma e uma sincronização poderiam duplicar itens.
let cartQueue: Promise<unknown> = Promise.resolve();
function inCartQueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = cartQueue.then(operation, operation);
  cartQueue = result.catch(() => undefined);
  return result;
}

/** Itens e quantidades (sem preço): quando muda, a cotação de frete anterior deixa de valer. */
export const cartSignature = (items: Pick<LocalCartItem, 'skuId' | 'quantity'>[]): string =>
  items.map((i) => `${i.skuId}:${i.quantity}`).join('|');

export const cartSubtotal = (items: Pick<LocalCartItem, 'unitPrice' | 'quantity'>[]): number =>
  items.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0);

export const sameShipping = (a: ShippingQuote | null, b: ShippingQuote | null): boolean =>
  !!a && !!b && a.carrier === b.carrier && a.service === b.service;

interface CartState {
  sessionId: string;
  items: LocalCartItem[];
  isDrawerOpen: boolean;
  shippingZip: string;
  shippingQuotes: ShippingQuote[];
  selectedShipping: ShippingQuote | null;
  isLoading: boolean;
  error: string | null;
  /** Item recusado pela loja ao adicionar (ex.: saiu de venda). Some na próxima alteração do carrinho. */
  addError: string | null;

  openDrawer: () => void;
  closeDrawer: () => void;
  /** Devolve false se a loja recusou o item; o motivo fica em `addError`. */
  addItem: (item: Omit<LocalCartItem, 'quantity'> & { quantity?: number }) => Promise<boolean>;
  updateQuantity: (skuId: string, quantity: number) => Promise<void>;
  removeItem: (skuId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  /**
   * Cota o frete do carrinho atual e atualiza os preços dos itens com os do servidor, que são os cobrados. Mantém a
   * opção escolhida, se ainda existir. Em caso de falha devolve lista vazia e preenche `error`.
   * previewSkuId (página do produto): cota com 1 unidade desse SKU, sem alterar o carrinho nem a cotação da tela.
   */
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
      addError: null,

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

        set({ items: nextItems, isDrawerOpen: true, error: null, addError: null, shippingQuotes: [] });

        try {
          await inCartQueue(() => ecommerceApi.addCartItem(incoming.skuId, qtyToAdd, sessionId));
        } catch (err: unknown) {
          const response = (err as { response?: { status?: number; data?: { message?: string } } })?.response;
          if (response?.status === 400) {
            // Desfaz só esta inclusão; outras alterações feitas enquanto a loja respondia continuam
            set({
              items: get().items.flatMap((i) => {
                if (i.skuId !== incoming.skuId) return [i];
                const quantity = existing ? Math.min(i.quantity, existing.quantity) : 0;
                return quantity > 0 ? [{ ...i, quantity }] : [];
              }),
              shippingQuotes: [],
              addError: response.data?.message || 'Não foi possível adicionar este item.',
            });
            return false;
          }
          // Mantém item no estado local caso o backend esteja indisponível
        }
        return true;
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
          shippingQuotes: [],
          error: null,
          addError: null,
        });

        try {
          await inCartQueue(() => ecommerceApi.updateCartItem(skuId, clamped, sessionId));
        } catch {
          // Estado local preservado
        }
      },

      removeItem: async (skuId) => {
        const { sessionId, items } = get();
        const remaining = items.filter((i) => i.skuId !== skuId);
        set({
          items: remaining,
          shippingQuotes: [],
          selectedShipping: remaining.length === 0 ? null : get().selectedShipping,
          error: null,
          addError: null,
        });

        try {
          await inCartQueue(() => ecommerceApi.removeCartItem(skuId, sessionId));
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
          addError: null,
        });
        try {
          await inCartQueue(() => ecommerceApi.clearCart(sessionId));
        } catch {
          // Ignora falha de rede após limpar localmente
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
          const { cart, quotes } = await inCartQueue(async () => {
            const synced = await mirrorCartOnServer(sessionId, [...items, ...preview]);
            const result = await ecommerceApi.calculateShipping({ destinationZip: cleanZip, sessionId });
            return { cart: synced, quotes: Array.isArray(result) ? result : [] };
          });
          // O carrinho mudou durante a cotação: ela já não vale
          if (cartSignature(get().items) !== cartSignature(items)) {
            return get().calculateShipping(zip, previewSkuId);
          }
          const serverPrice = new Map(cart.items.map((i) => [i.skuId, i.unitPrice]));
          set({ items: get().items.map((i) => ({ ...i, unitPrice: serverPrice.get(i.skuId) ?? i.unitPrice })) });
          if (preview.length === 0) {
            const available = quotes.filter((q) => q.available);
            const previous = get().selectedShipping;
            set({
              shippingQuotes: quotes,
              selectedShipping: available.find((q) => sameShipping(q, previous)) || available[0] || null,
            });
          }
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
