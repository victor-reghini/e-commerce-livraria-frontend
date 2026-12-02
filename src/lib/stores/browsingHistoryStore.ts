import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

const MAX_HISTORY_ITEMS = 16;

export interface BrowsingHistoryItem {
  id: string;
  slug: string;
  title: string;
  coverUrl?: string;
  authorNames: string;
  price: number;
  promotionalPrice?: number;
  isEbook?: boolean;
  bindingType?: string;
  viewedAt: number;
}

interface BrowsingHistoryState {
  items: BrowsingHistoryItem[];
  recordView: (item: Omit<BrowsingHistoryItem, 'viewedAt'>) => void;
  removeItem: (id: string) => void;
  clearHistory: () => void;
}

export const useBrowsingHistoryStore = create<BrowsingHistoryState>()(
  persist(
    (set, get) => ({
      items: [],

      recordView: (incoming) => {
        if (!incoming.id || !incoming.slug) return;
        const filtered = get().items.filter((entry) => entry.id !== incoming.id);
        const next: BrowsingHistoryItem = {
          ...incoming,
          viewedAt: Date.now(),
        };
        set({
          items: [next, ...filtered].slice(0, MAX_HISTORY_ITEMS),
        });
      },

      removeItem: (id) => {
        set({
          items: get().items.filter((entry) => entry.id !== id),
        });
      },

      clearHistory: () => set({ items: [] }),
    }),
    {
      name: 'livraria-browsing-history',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items }),
    }
  )
);
