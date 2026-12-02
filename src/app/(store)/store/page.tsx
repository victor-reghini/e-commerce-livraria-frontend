'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ecommerceApi } from '@/lib/api/ecommerce';
import { taxonomyApi } from '@/lib/api/taxonomy';
import { useCartStore } from '@/lib/stores/cartStore';
import { useAuthStore } from '@/lib/stores/authStore';
import { useBrowsingHistoryStore } from '@/lib/stores/browsingHistoryStore';
import { BookCarouselShelf } from '@/components/store/BookCarouselShelf';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import type { Category, Product } from '@/types/catalog';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sparkles,
  BookOpen,
  ShoppingBag,
  Search,
  FileText,
  Paperclip,
  RefreshCw,
  Tag,
} from 'lucide-react';

type QuickTab = 'ALL' | 'PROMOS' | 'EBOOKS';

function StoreCatalogContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') || '';

  const { user } = useAuthStore();
  const { addItem } = useCartStore();
  const {
    items: historyItems,
    removeItem: removeHistoryItem,
    clearHistory,
  } = useBrowsingHistoryStore();

  const [mounted, setMounted] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [quickTab, setQuickTab] = useState<QuickTab>('ALL');

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchCatalog = async (query: string, categoryId: string) => {
    setIsLoading(true);
    try {
      const list = await ecommerceApi.listStoreProducts({
        query,
        categoryId: categoryId || undefined,
        page: 0,
        size: 60,
      });
      setProducts(Array.isArray(list) ? list : []);
    } catch {
      setProducts([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    taxonomyApi
      .listCategories()
      .then((cats) => setCategories(Array.isArray(cats) ? cats : []))
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    setSearchQuery(initialQuery);
    fetchCatalog(initialQuery, selectedCategoryId);
  }, [initialQuery, selectedCategoryId]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCatalog(searchQuery.trim(), selectedCategoryId);
  };

  const visibleProducts = useMemo(() => {
    if (quickTab === 'PROMOS') {
      return products.filter((p) =>
        (p.skus || []).some(
          (s) => s.promotionalPrice !== undefined && s.promotionalPrice !== null && s.promotionalPrice > 0 && s.promotionalPrice < s.price
        )
      );
    }
    if (quickTab === 'EBOOKS') {
      return products.filter((p) =>
        (p.skus || []).some((s) => Boolean(s.isEbook || s.ebookMetadata))
      );
    }
    return products;
  }, [products, quickTab]);

  const handleAddProduct = async (book: Product) => {
    const sku = book.skus?.[0];
    if (!sku) return;
    const cover = book.coverUrl || sku.coverUrl;
    const hasPromo =
      sku.promotionalPrice !== undefined &&
      sku.promotionalPrice !== null &&
      sku.promotionalPrice > 0 &&
      sku.promotionalPrice < sku.price;
    const unitPrice = hasPromo ? sku.promotionalPrice! : sku.price;

    await addItem(
      {
        skuId: sku.id,
        productId: book.id,
        slug: book.slug,
        skuCode: sku.skuCode,
        title: book.title,
        coverUrl: cover,
        bindingType: sku.bindingType,
        unitPrice,
        catalogPrice: hasPromo ? sku.price : undefined,
        maxStock: sku.availableStock ?? 99,
        isEbook: Boolean(sku.isEbook || sku.ebookMetadata),
      },
      user?.id
    );
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-primary to-primary/80 text-primary-foreground p-8 sm:p-12 shadow-lg flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-3 max-w-xl text-center md:text-left">
          <Badge variant="secondary" className="text-xs bg-white/20 text-white hover:bg-white/30">
            <Sparkles className="w-3 h-3 mr-1" />
            Acervo Livraria EDUEM
          </Badge>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Livros físicos, edições digitais e pesquisas acadêmicas
          </h1>
          <p className="text-sm opacity-90">
            Cotações de frete em tempo real via Correios/Melhor Envio, checkout transparente e e-books disponíveis na hora.
          </p>
          <div className="flex flex-wrap gap-2 justify-center md:justify-start pt-1">
            <Button
              size="sm"
              variant={quickTab === 'PROMOS' ? 'secondary' : 'outline'}
              onClick={() => setQuickTab('PROMOS')}
              className={
                quickTab === 'PROMOS'
                  ? 'text-xs'
                  : 'text-xs bg-white/10 border-white/30 text-white hover:bg-white/20'
              }
            >
              <Tag className="w-3.5 h-3.5 mr-1" />
              Ofertas & Promoções
            </Button>
            <Button
              size="sm"
              variant={quickTab === 'EBOOKS' ? 'secondary' : 'outline'}
              onClick={() => setQuickTab('EBOOKS')}
              className={
                quickTab === 'EBOOKS'
                  ? 'text-xs'
                  : 'text-xs bg-white/10 border-white/30 text-white hover:bg-white/20'
              }
            >
              <FileText className="w-3.5 h-3.5 mr-1" />
              E-books Digitais
            </Button>
          </div>
        </div>
        <div className="p-6 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 flex flex-col items-center">
          <BookOpen className="w-16 h-16 mb-2" />
          <span className="text-xs font-semibold uppercase tracking-wider">Catálogo Online</span>
        </div>
      </div>

      {/* Filters & Header */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'ALL', label: 'Todos os Livros' },
                { id: 'PROMOS', label: 'Em Promoção' },
                { id: 'EBOOKS', label: 'E-books PDF/EPUB' },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.id}
                size="sm"
                variant={quickTab === tab.id ? 'default' : 'outline'}
                onClick={() => setQuickTab(tab.id)}
                className="text-xs"
              >
                {tab.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <select
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="flex h-9 rounded-md border border-input bg-card px-3 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-ring sm:w-52"
            >
              <option value="">Todas as Categorias</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <form onSubmit={handleSearch} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrar títulos..."
                  className="pl-9 h-9 w-full sm:w-56 text-xs"
                />
              </div>
              <Button type="submit" size="sm" variant="secondary" className="h-9 text-xs">
                Filtrar
              </Button>
            </form>
          </div>
        </div>

        {/* Product Grid */}
        {isLoading ? (
          <div className="py-16 text-center text-muted-foreground text-sm">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
            Carregando livros...
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground text-sm border border-dashed border-border rounded-xl">
            Nenhum livro encontrado para os filtros atuais.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {visibleProducts.map((book) => {
              const primarySku = book.skus?.[0];
              const coverUrl = book.coverUrl || primarySku?.coverUrl;
              const authorNames =
                (book.authors || [])
                  .map((a) => a.authorName || a.name)
                  .filter(Boolean)
                  .join(', ') || 'EDUEM';
              const regularPrice = primarySku?.price || 0;
              const promoPrice = primarySku?.promotionalPrice;
              const hasPromo =
                promoPrice !== undefined &&
                promoPrice !== null &&
                promoPrice > 0 &&
                promoPrice < regularPrice;
              const effectivePrice = hasPromo ? promoPrice! : regularPrice;
              const isEbook = Boolean(primarySku?.isEbook || primarySku?.ebookMetadata);
              const previewAttachment = primarySku?.attachments?.find(
                (att) => att.kind === 'PREVIEW_PDF' && att.url
              );
              const stock = primarySku?.availableStock ?? 0;

              return (
                <Card key={book.id} className="overflow-hidden hover:shadow-md transition-shadow flex flex-col">
                  <Link
                    href={`/store/products/${book.slug}`}
                    className="h-56 bg-muted flex items-center justify-center text-muted-foreground border-b border-border overflow-hidden relative"
                  >
                    {coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={coverUrl}
                        alt={book.title}
                        className="w-full h-full object-contain p-2 bg-white dark:bg-zinc-900"
                        loading="lazy"
                      />
                    ) : (
                      <BookOpen className="w-12 h-12 opacity-40" />
                    )}
                    {hasPromo && (
                      <Badge className="absolute top-2.5 right-2.5 bg-amber-500 hover:bg-amber-500 text-white text-[10px]">
                        -{Math.round(((regularPrice - effectivePrice) / regularPrice) * 100)}%
                      </Badge>
                    )}
                  </Link>

                  <CardHeader className="p-4 pb-2 flex-1">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <Badge variant={isEbook ? 'secondary' : 'outline'} className="text-[10px]">
                        {isEbook
                          ? `E-book ${primarySku?.ebookMetadata?.fileFormat || 'Digital'}`
                          : primarySku?.bindingType || 'BROCHURA'}
                      </Badge>
                      {book.categoryName && (
                        <span className="text-[11px] text-muted-foreground truncate max-w-[120px]">
                          {book.categoryName}
                        </span>
                      )}
                    </div>
                    <Link href={`/store/products/${book.slug}`} className="hover:text-primary">
                      <CardTitle className="text-sm line-clamp-2 leading-snug" title={book.title}>
                        {book.title}
                      </CardTitle>
                    </Link>
                    <CardDescription className="text-xs line-clamp-1">{authorNames}</CardDescription>
                  </CardHeader>

                  <CardContent className="p-4 pt-2 flex items-center justify-between gap-2 border-t border-border mt-auto">
                    <div className="flex flex-col">
                      {hasPromo && (
                        <span className="text-[11px] text-muted-foreground line-through">
                          {formatCurrencyBRL(regularPrice)}
                        </span>
                      )}
                      <span className="font-bold text-foreground text-base">
                        {effectivePrice > 0 ? formatCurrencyBRL(effectivePrice) : 'Gratuito'}
                      </span>
                      {previewAttachment?.url && (
                        <a
                          href={previewAttachment.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
                        >
                          <Paperclip className="w-3 h-3" />
                          Ver sumário PDF
                        </a>
                      )}
                    </div>

                    <Button
                      size="sm"
                      variant="default"
                      className="text-xs h-8 shrink-0"
                      disabled={!primarySku || (!isEbook && stock <= 0)}
                      onClick={() => handleAddProduct(book)}
                    >
                      <ShoppingBag className="w-3.5 h-3.5 mr-1" />
                      {!isEbook && stock <= 0 ? 'Esgotado' : 'Adicionar'}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {mounted && historyItems.length > 0 && (
        <div className="pt-8 border-t border-border">
          <BookCarouselShelf
            variant="compact"
            title="Seu histórico de navegação"
            items={historyItems}
            actionLabel="Limpar histórico"
            onActionClick={clearHistory}
            onRemoveItem={removeHistoryItem}
          />
        </div>
      )}
    </div>
  );
}

export default function StoreHomePage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-muted-foreground text-sm">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
          Carregando loja...
        </div>
      }
    >
      <StoreCatalogContent />
    </Suspense>
  );
}
