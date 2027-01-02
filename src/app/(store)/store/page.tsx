'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ecommerceApi } from '@/lib/api/ecommerce';
import { taxonomyApi } from '@/lib/api/taxonomy';
import { settingsApi } from '@/lib/api/settings';
import { useCartStore } from '@/lib/stores/cartStore';
import { useBrowsingHistoryStore } from '@/lib/stores/browsingHistoryStore';
import { BookCarouselShelf } from '@/components/store/BookCarouselShelf';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import {
  defaultSku,
  distributionLabel,
  isDigitalSku,
  offeredSkus,
  resolveSkuAvailableStock,
  skuFormatLabel,
} from '@/lib/utils/catalogHelpers';
import type { Category, Product } from '@/types/catalog';
import type { StoreBanner } from '@/types/settings';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { LoadError } from '@/components/ui/load-error';
import { BookGridSkeleton, StorefrontPageSkeleton } from '@/components/ui/skeleton';
import {
  Sparkles,
  BookOpen,
  ShoppingBag,
  Search,
  FileText,
  Paperclip,
  Tag,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

type QuickTab = 'ALL' | 'PROMOS' | 'EBOOKS' | 'DOACAO' | 'DOWNLOAD_GRATUITO';

function StoreCatalogContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const initialTabParam = searchParams.get('tab');
  const resolvedInitialTab: QuickTab =
    initialTabParam === 'PROMOS' || initialTabParam === 'EBOOKS' ? initialTabParam : 'ALL';

  const { addItem } = useCartStore();
  const {
    items: historyItems,
    removeItem: removeHistoryItem,
    clearHistory,
  } = useBrowsingHistoryStore();

  const [mounted, setMounted] = useState(false);
  const [banners, setBanners] = useState<StoreBanner[]>([]);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [quickTab, setQuickTab] = useState<QuickTab>(resolvedInitialTab);

  useEffect(() => {
    setMounted(true);
    settingsApi
      .getPublicStoreBanners()
      .then((list) => setBanners(list))
      .catch(() => setBanners([]));
  }, []);

  useEffect(() => {
    if (initialTabParam === 'PROMOS' || initialTabParam === 'EBOOKS') {
      setQuickTab(initialTabParam);
    }
  }, [initialTabParam]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % banners.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [banners.length]);

  const fetchCatalog = async (query: string, categoryId: string) => {
    setIsLoading(true);
    try {
      const list = await ecommerceApi.listAllStoreProducts({
        query,
        categoryId: categoryId || undefined,
      });
      setProducts(Array.isArray(list) ? list : []);
      setCatalogFailed(false);
    } catch {
      setProducts([]);
      setCatalogFailed(true);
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
      return products.filter((p) => (p.skus || []).some((s) => s.active !== false && isDigitalSku(s)));
    }
    if (quickTab === 'DOACAO' || quickTab === 'DOWNLOAD_GRATUITO') {
      return products.filter((p) =>
        (p.skus || []).some((s) => s.active !== false && s.distribution === quickTab)
      );
    }
    return products;
  }, [products, quickTab]);

  const {
    page: catalogPage,
    setPage: setCatalogPage,
    pageSize: catalogPageSize,
    setPageSize: setCatalogPageSize,
    totalItems: catalogTotalItems,
    totalPages: catalogTotalPages,
    paginatedItems: paginatedProducts,
  } = usePagination(visibleProducts, 16);

  const handleAddProduct = async (book: Product) => {
    const sku = defaultSku(book);
    if (!sku) return;
    const cover = book.coverUrl || sku.coverUrl;
    const hasPromo =
      sku.promotionalPrice !== undefined &&
      sku.promotionalPrice !== null &&
      sku.promotionalPrice > 0 &&
      sku.promotionalPrice < sku.price;
    const unitPrice = hasPromo ? sku.promotionalPrice! : sku.price;

    const isEbook = isDigitalSku(sku);
    const resolvedStock = resolveSkuAvailableStock(sku, undefined, products);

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
        maxStock: isEbook ? 99 : Math.max(1, resolvedStock || 0),
      }
    );
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner / Carrossel Dinâmico de Banners */}
      {banners.length > 0 ? (
        (() => {
          const activeBanner = banners[bannerIndex % banners.length];
          const hasTitle = Boolean(activeBanner.title?.trim());
          const hasSubtitle = Boolean(activeBanner.subtitle?.trim());
          const hasBadge = Boolean(activeBanner.badgeText?.trim());
          const hasCtaLabel = Boolean(activeBanner.ctaLabel?.trim());
          const hasTextContent = hasTitle || hasSubtitle || hasBadge || hasCtaLabel;
          const isImageOnly = Boolean(activeBanner.imageUrl) && !hasTextContent;
          const bannerHref = activeBanner.ctaHref?.trim() || '';
          const isExternalHref = /^https?:\/\//i.test(bannerHref);

          return (
            <div
              className={`rounded-2xl shadow-lg relative overflow-hidden min-h-[240px] sm:min-h-[280px] flex flex-col md:flex-row items-center justify-between gap-6 transition-all ${
                isImageOnly ? '' : 'p-8 sm:p-12'
              }`}
              style={{
                backgroundColor: activeBanner.backgroundColor || '#1d4ed8',
                color: activeBanner.textColor || '#ffffff',
              }}
            >
              {activeBanner.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeBanner.imageUrl}
                  alt={activeBanner.title?.trim() || 'Banner promocional'}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              {activeBanner.imageUrl && hasTextContent && (
                <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/20" />
              )}

              {bannerHref && !hasCtaLabel &&
                (isExternalHref ? (
                  <a
                    href={bannerHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={activeBanner.title?.trim() || 'Abrir destaque'}
                    className="absolute inset-0 z-10"
                  />
                ) : (
                  <Link
                    href={bannerHref}
                    aria-label={activeBanner.title?.trim() || 'Abrir destaque'}
                    className="absolute inset-0 z-10"
                  />
                ))}

              {hasTextContent && (
                <div className="relative z-10 space-y-3 max-w-xl text-center md:text-left">
                  {hasBadge && (
                    <Badge variant="secondary" className="text-xs bg-white/20 text-white hover:bg-white/30">
                      <Sparkles className="w-3 h-3 mr-1" />
                      {activeBanner.badgeText}
                    </Badge>
                  )}
                  {hasTitle && (
                    <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                      {activeBanner.title}
                    </h1>
                  )}
                  {hasSubtitle && (
                    <p className="text-sm opacity-90">{activeBanner.subtitle}</p>
                  )}
                  {hasCtaLabel && (
                    <div className="flex flex-wrap gap-2 justify-center md:justify-start pt-1">
                      {bannerHref ? (
                        isExternalHref ? (
                          <a href={bannerHref} target="_blank" rel="noopener noreferrer">
                            <Button size="sm" variant="secondary" className="text-xs font-semibold">
                              {activeBanner.ctaLabel}
                            </Button>
                          </a>
                        ) : (
                          <Link href={bannerHref}>
                            <Button size="sm" variant="secondary" className="text-xs font-semibold">
                              {activeBanner.ctaLabel}
                            </Button>
                          </Link>
                        )
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="text-xs font-semibold cursor-default"
                        >
                          {activeBanner.ctaLabel}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {banners.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Banner anterior"
                    onClick={() =>
                      setBannerIndex((prev) => (prev - 1 + banners.length) % banners.length)
                    }
                    className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 text-white absolute left-3 top-1/2 -translate-y-1/2 z-20 cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Próximo banner"
                    onClick={() => setBannerIndex((prev) => (prev + 1) % banners.length)}
                    className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 text-white absolute right-3 top-1/2 -translate-y-1/2 z-20 cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <div className="flex gap-1.5 absolute bottom-3 left-1/2 -translate-x-1/2 z-20">
                    {banners.map((b, i) => (
                      <button
                        key={b.id}
                        type="button"
                        aria-label={`Ir para banner ${i + 1}`}
                        onClick={() => setBannerIndex(i)}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          i === bannerIndex % banners.length
                            ? 'w-6 bg-white'
                            : 'w-2 bg-white/50 hover:bg-white/80'
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          );
        })()
      ) : (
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
      )}

      {/* Filters & Header */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'ALL', label: 'Todos os Livros' },
                { id: 'PROMOS', label: 'Em Promoção' },
                { id: 'EBOOKS', label: 'E-books PDF/EPUB' },
                { id: 'DOACAO', label: 'Para doação' },
                { id: 'DOWNLOAD_GRATUITO', label: 'Download gratuito' },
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
          <BookGridSkeleton count={8} />
        ) : catalogFailed ? (
          <LoadError
            message="Não foi possível carregar os livros agora."
            onRetry={() => fetchCatalog(searchQuery.trim(), selectedCategoryId)}
            className="p-6"
          />
        ) : visibleProducts.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground text-sm border border-dashed border-border rounded-xl">
            Nenhum livro encontrado para os filtros atuais.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {paginatedProducts.map((book) => {
              // Com um filtro de e-book, doação ou download, o cartão mostra a variação que passou no filtro
              const primarySku =
                book.skus?.find(
                  (s) => s.active !== false && (quickTab === 'EBOOKS' ? isDigitalSku(s) : s.distribution === quickTab)
                ) ?? defaultSku(book);
              const formats = offeredSkus(book);
              const bothFormats = formats.some(isDigitalSku) && !formats.every(isDigitalSku);
              const offerLabel = distributionLabel(primarySku);
              const coverUrl = book.coverUrl || primarySku?.coverUrl;
              const authorNames =
                (book.authors || [])
                  .map((a) => a.authorName || a.name)
                  .filter(Boolean)
                  .join(', ') || 'EDUEM';
              const regularPrice = primarySku?.price || 0;
              const promoPrice = primarySku?.promotionalPrice;
              const hasPromo =
                !offerLabel &&
                promoPrice !== undefined &&
                promoPrice !== null &&
                promoPrice > 0 &&
                promoPrice < regularPrice;
              const effectivePrice = hasPromo ? promoPrice! : regularPrice;
              const isEbook = isDigitalSku(primarySku);
              const previewAttachment = primarySku?.attachments?.find(
                (att) => att.kind === 'PREVIEW_PDF' && att.url
              );
              const stock = primarySku ? resolveSkuAvailableStock(primarySku, undefined, products) : 0;
              const bundleItems = primarySku?.bundleItems || [];
              const isKit =
                book.productType === 'BUNDLE' ||
                Boolean(primarySku?.isBundle) ||
                bundleItems.length > 0;
              const kitItemTitles = bundleItems.map((bi) => {
                if (bi.itemTitle && !bi.itemTitle.startsWith('Componente ')) {
                  return bi.quantity > 1 ? `${bi.quantity}x ${bi.itemTitle}` : bi.itemTitle;
                }
                const matchedProd = products.find((p) =>
                  p.skus?.some((s) => s.id === bi.itemSkuId)
                );
                const name = matchedProd?.title || bi.itemTitle || bi.itemSkuCode;
                return bi.quantity > 1 ? `${bi.quantity}x ${name}` : name;
              });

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
                    {isKit && (
                      <Badge className="absolute top-2.5 left-2.5 bg-purple-600 hover:bg-purple-600 text-white text-[10px]">
                        Kit
                      </Badge>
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
                        {bothFormats
                          ? 'Impresso e e-book'
                          : isEbook
                            ? `E-book ${primarySku?.ebookMetadata?.fileFormat || 'Digital'}`
                            : skuFormatLabel(primarySku)}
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
                    {kitItemTitles.length > 0 && (
                      <p className="text-[11px] text-muted-foreground line-clamp-2 mt-1">
                        <span className="font-medium text-foreground">Fazem parte deste kit:</span>{' '}
                        {kitItemTitles.join(', ')}
                      </p>
                    )}
                  </CardHeader>

                  <CardContent className="p-4 pt-2 flex items-center justify-between gap-2 border-t border-border mt-auto">
                    <div className="flex flex-col">
                      {hasPromo && (
                        <span className="text-[11px] text-muted-foreground line-through">
                          Preço de Capa: {formatCurrencyBRL(regularPrice)}
                        </span>
                      )}
                      <span className="font-bold text-foreground text-base">
                        {offerLabel || (effectivePrice > 0 ? formatCurrencyBRL(effectivePrice) : 'Gratuito')}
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

                    {offerLabel && primarySku?.active !== false ? (
                      <Link href={`/store/products/${book.slug}?sku=${primarySku!.id}`}>
                        <Button size="sm" variant="secondary" className="text-xs h-8 shrink-0">
                          {primarySku!.distribution === 'DOACAO' ? 'Solicitar' : 'Ver livro'}
                        </Button>
                      </Link>
                    ) : formats.length > 1 ? (
                      <Link href={`/store/products/${book.slug}?sku=${primarySku!.id}`}>
                        <Button size="sm" className="text-xs h-8 shrink-0">
                          Escolher formato
                        </Button>
                      </Link>
                    ) : (
                    <Button
                      size="sm"
                      variant="default"
                      className="text-xs h-8 shrink-0"
                      disabled={!primarySku || primarySku.active === false || (!isEbook && stock <= 0)}
                      onClick={() => handleAddProduct(book)}
                    >
                      <ShoppingBag className="w-3.5 h-3.5 mr-1" />
                      {primarySku?.active === false ? 'Fora de venda' : !isEbook && stock <= 0 ? 'Esgotado' : 'Adicionar'}
                    </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {!isLoading && visibleProducts.length > 0 && (
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <Pagination
              page={catalogPage}
              totalPages={catalogTotalPages}
              totalItems={catalogTotalItems}
              pageSize={catalogPageSize}
              onPageChange={(next) => {
                setCatalogPage(next);
                if (typeof window !== 'undefined') {
                  window.scrollTo({ top: 280, behavior: 'smooth' });
                }
              }}
              onPageSizeChange={setCatalogPageSize}
              pageSizeOptions={[12, 16, 24, 48]}
              className="border-t-0"
            />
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
    <Suspense fallback={<StorefrontPageSkeleton />}>
      <StoreCatalogContent />
    </Suspense>
  );
}
