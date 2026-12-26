'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTenantStore } from '@/lib/stores/tenantStore';
import { useAuthStore } from '@/lib/stores/authStore';
import { useCartStore } from '@/lib/stores/cartStore';
import { ecommerceApi } from '@/lib/api/ecommerce';
import { settingsApi } from '@/lib/api/settings';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import { defaultSku } from '@/lib/utils/catalogHelpers';
import type { Product } from '@/types/catalog';
import type { PublicStoreConfig } from '@/types/settings';
import { CartDrawer } from '@/components/store/CartDrawer';
import { Button } from '@/components/ui/button';
import {
  BookOpen,
  ShoppingCart,
  User,
  Search,
  Store,
  PackageCheck,
} from 'lucide-react';

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { tenantInfo, fetchTenantInfo, applyBrandColors } = useTenantStore();
  const { isAuthenticated, user } = useAuthStore();
  const { items, openDrawer } = useCartStore();

  const [mounted, setMounted] = useState(false);
  const [storeConfig, setStoreConfig] = useState<PublicStoreConfig | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    fetchTenantInfo().catch(() => {});
    settingsApi
      .getPublicStoreConfig()
      .then((cfg) => {
        setStoreConfig(cfg);
        if (cfg?.primaryColor) {
          applyBrandColors(cfg.primaryColor);
        }
      })
      .catch(() => {});
  }, [fetchTenantInfo, applyBrandColors]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    const clean = searchTerm.trim();
    if (clean.length < 2) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await ecommerceApi.searchStoreAutocomplete(clean, 6);
        setSuggestions(Array.isArray(res) ? res : []);
        setShowDropdown(true);
      } catch {
        setSuggestions([]);
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  const totalCartItems = mounted
    ? items.reduce((acc, item) => acc + item.quantity, 0)
    : 0;

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchTerm.trim();
    setShowDropdown(false);
    router.push(clean ? `/store?q=${encodeURIComponent(clean)}` : '/store');
  };

  const activeLogoUrl = storeConfig?.logoUrl || tenantInfo?.logoUrl || null;
  const activeName = storeConfig?.name || tenantInfo?.name || 'Livraria Virtual';
  const freeThreshold =
    storeConfig?.freeShippingThreshold ??
    (typeof tenantInfo?.visualSettings?.freeShippingThreshold === 'number'
      ? tenantInfo.visualSettings.freeShippingThreshold
      : 150);
  const topBannerText =
    storeConfig?.topBarMessage ||
    (typeof tenantInfo?.visualSettings?.topBarMessage === 'string'
      ? tenantInfo.visualSettings.topBarMessage
      : '') ||
    (freeThreshold > 0
      ? `Frete grátis em compras acima de ${formatCurrencyBRL(freeThreshold)} ou retirada presencial na livraria!`
      : 'Entregas para todo o Brasil ou retirada presencial no balcão da livraria!');

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Top Banner */}
      <div className="bg-primary text-primary-foreground py-1.5 px-4 text-center text-xs font-medium">
        {topBannerText}
      </div>

      {/* Main Store Header */}
      <header className="border-b border-border bg-card sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/store" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center font-bold overflow-hidden">
              {activeLogoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeLogoUrl}
                  alt={activeName}
                  className="w-full h-full object-contain bg-white"
                />
              ) : (
                <BookOpen className="w-5 h-5" />
              )}
            </div>
            <span className="font-bold text-lg tracking-tight hidden sm:inline">
              {activeName}
            </span>
          </Link>

          {/* Search Bar com Autocomplete em Tempo Real */}
          <div ref={searchBoxRef} className="flex-1 max-w-md relative">
            <form onSubmit={handleSubmitSearch} className="flex items-center relative">
              <Search className="w-4 h-4 absolute left-3 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onFocus={() => {
                  if (suggestions.length > 0) setShowDropdown(true);
                }}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar livros por título, autor ou ISBN..."
                className="w-full pl-9 pr-4 py-2 rounded-full border border-input bg-muted/40 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </form>

            {showDropdown && (suggestions.length > 0 || isSearching) && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-card border border-border rounded-xl shadow-xl overflow-hidden z-50">
                {isSearching ? (
                  <div className="p-3 text-xs text-muted-foreground">Buscando no acervo...</div>
                ) : (
                  <div className="divide-y divide-border max-h-80 overflow-y-auto">
                    {suggestions.map((prod) => {
                      const sku = defaultSku(prod);
                      const cover = prod.coverUrl || sku?.coverUrl;
                      const price =
                        sku?.promotionalPrice && sku.promotionalPrice > 0 && sku.promotionalPrice < sku.price
                          ? sku.promotionalPrice
                          : sku?.price || 0;
                      const authorTxt = (prod.authors || [])
                        .map((a) => a.authorName || a.name)
                        .filter(Boolean)
                        .join(', ');

                      return (
                        <Link
                          key={prod.id}
                          href={`/store/products/${prod.slug}`}
                          onClick={() => setShowDropdown(false)}
                          className="flex items-center gap-3 p-2.5 hover:bg-muted/60 transition-colors"
                        >
                          <div className="w-9 h-12 rounded border border-border bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                            {cover ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={cover} alt={prod.title} className="w-full h-full object-cover" />
                            ) : (
                              <BookOpen className="w-4 h-4 text-muted-foreground opacity-40" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-foreground line-clamp-1">
                              {prod.title}
                            </div>
                            <div className="text-[11px] text-muted-foreground line-clamp-1">
                              {authorTxt || 'EDUEM'}
                            </div>
                          </div>
                          <span className="text-xs font-bold text-primary shrink-0">
                            {price > 0 ? formatCurrencyBRL(price) : 'Gratuito'}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link href="/store/account">
              <Button variant="ghost" size="sm" className="text-xs">
                <PackageCheck className="w-4 h-4 sm:mr-1.5" />
                <span className="hidden sm:inline">Meus Pedidos</span>
              </Button>
            </Link>

            {isAuthenticated ? (
              <Link href={user?.role && user.role !== 'CUSTOMER' ? '/admin' : '/store/account'}>
                <Button variant="ghost" size="sm" className="text-xs">
                  <User className="w-4 h-4 mr-1.5" />
                  <span className="hidden md:inline">{user?.name?.split(' ')[0]}</span>
                </Button>
              </Link>
            ) : (
              <Link href="/login">
                <Button variant="ghost" size="sm" className="text-xs">
                  Entrar
                </Button>
              </Link>
            )}

            <Button size="sm" onClick={openDrawer} className="relative">
              <ShoppingCart className="w-4 h-4 sm:mr-1.5" />
              <span className="hidden sm:inline">Carrinho</span>
              <span className="ml-1.5 bg-white text-primary rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none">
                {totalCartItems}
              </span>
            </Button>
          </div>
        </div>
      </header>

      {/* Store Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">{children}</main>

      {/* Footer */}
      <footer className="border-t border-border bg-card py-8 mt-12 text-xs text-muted-foreground">
        <div className="max-w-7xl mx-auto px-4 text-center space-y-2">
          <p>
            © 2026 {activeName}.{' '}
            {storeConfig?.footerText || 'Todos os direitos reservados.'}
          </p>
          {(storeConfig?.address || storeConfig?.supportPhone || storeConfig?.supportEmail) && (
            <p className="text-[11px] text-muted-foreground/90">
              {[storeConfig.address, storeConfig.supportPhone, storeConfig.supportEmail]
                .filter(Boolean)
                .join(' • ')}
            </p>
          )}
          <p className="flex items-center justify-center gap-2">
            <Store className="w-3.5 h-3.5" />
            {storeConfig?.tagline || 'Plataforma E-Commerce Headless Multi-Tenant'}
          </p>
        </div>
      </footer>

      <CartDrawer />
    </div>
  );
}
