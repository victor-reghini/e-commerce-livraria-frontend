'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ecommerceApi } from '@/lib/api/ecommerce';
import { catalogApi } from '@/lib/api/catalog';
import { EbookDownload } from '@/components/store/EbookDownload';
import { useAuthStore } from '@/lib/stores/authStore';
import { useCartStore } from '@/lib/stores/cartStore';
import { useBrowsingHistoryStore } from '@/lib/stores/browsingHistoryStore';
import {
  BookCarouselShelf,
  mapProductToCarouselItem,
  type CarouselBookItem,
} from '@/components/store/BookCarouselShelf';
import { formatCEP, formatCurrencyBRL } from '@/lib/utils/formatters';
import {
  sanitizeCatalogingSheetText,
  extractPreviewLinksFromCatalogingSheet,
  defaultSku,
  distributionLabel,
  ebookFiles,
  isDigitalSku,
  offeredSkus,
  previewName,
  skuFormatLabel,
} from '@/lib/utils/catalogHelpers';
import type { Product, Sku } from '@/types/catalog';
import type { ShippingQuote } from '@/types/ecommerce';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BookDetailSkeleton } from '@/components/ui/skeleton';
import { isNotFound } from '@/lib/utils/apiError';
import {
  ArrowLeft,
  BookOpen,
  ShoppingCart,
  Zap,
  Truck,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  FileText,
  Boxes,
  ChevronRight,
} from 'lucide-react';

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const slug = String(params?.slug || '');

  const { addItem, closeDrawer, calculateShipping, shippingZip, isLoading: shippingLoading } =
    useCartStore();
  const {
    items: historyItems,
    recordView,
    removeItem: removeHistoryItem,
    clearHistory,
  } = useBrowsingHistoryStore();

  const [mounted, setMounted] = useState(false);
  const [product, setProduct] = useState<Product | null>(null);
  const [selectedSku, setSelectedSku] = useState<Sku | null>(null);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const [kitComponentProducts, setKitComponentProducts] = useState<
    Record<
      string,
      {
        title: string;
        slug: string;
        coverUrl?: string;
        price?: number;
        promotionalPrice?: number;
      }
    >
  >({});
  const [relatedBooks, setRelatedBooks] = useState<CarouselBookItem[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [zipInput, setZipInput] = useState(shippingZip || '');
  // Ao recarregar a página, o CEP guardado no aparelho só chega depois do primeiro render
  useEffect(() => {
    setZipInput((current) => current || shippingZip);
  }, [shippingZip]);
  const [previewQuotes, setPreviewQuotes] = useState<ShippingQuote[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const [ownedSkuId, setOwnedSkuId] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const ebookSkuId = selectedSku?.ebookMetadata ? selectedSku.id : null;
  useEffect(() => {
    setOwnedSkuId(null);
    if (!ebookSkuId || !isAuthenticated) return;
    let active = true;
    catalogApi
      .canDownloadEbook(ebookSkuId)
      .then((allowed) => active && allowed && setOwnedSkuId(ebookSkuId))
      .catch(() => undefined); // sem resposta, a página segue só com a compra
    return () => {
      active = false;
    };
  }, [ebookSkuId, isAuthenticated]);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    const loadProduct = async () => {
      setIsLoading(true);
      setErrorMsg(null);
      setLoadFailed(false);
      try {
        const data = await ecommerceApi.getStoreProductBySlug(slug);
        if (!active) return;
        setProduct(data);
        const wanted = new URLSearchParams(window.location.search).get('sku');
        const firstSku = data.skus.find((s) => s.id === wanted) ?? defaultSku(data) ?? null;
        setSelectedSku(firstSku);
        setSelectedImageUrl(data.coverUrl || firstSku?.coverUrl || null);
      } catch (err) {
        if (!active) return;
        setLoadFailed(!isNotFound(err));
        setErrorMsg(
          isNotFound(err)
            ? 'Livro não encontrado ou indisponível no catálogo.'
            : 'Não foi possível carregar este livro agora.'
        );
      } finally {
        if (active) setIsLoading(false);
      }
    };
    loadProduct();
    return () => {
      active = false;
    };
  }, [slug, loadAttempt]);

  useEffect(() => {
    if (!product) {
      setRelatedBooks([]);
      return;
    }

    recordView(mapProductToCarouselItem(product));

    let active = true;
    const loadRelatedBooks = async () => {
      setLoadingRelated(true);
      try {
        const candidates = new Map<string, Product>();
        const categoryList = await ecommerceApi
          .listStoreProducts({
            categoryId: product.categoryId || undefined,
            page: 0,
            size: 16,
          })
          .catch(() => [] as Product[]);

        for (const item of Array.isArray(categoryList) ? categoryList : []) {
          if (item.id !== product.id) {
            candidates.set(item.id, item);
          }
        }

        if (candidates.size < 10) {
          const fallbackList = await ecommerceApi
            .listStoreProducts({ page: 0, size: 20 })
            .catch(() => [] as Product[]);
          for (const item of Array.isArray(fallbackList) ? fallbackList : []) {
            if (item.id !== product.id && !candidates.has(item.id)) {
              candidates.set(item.id, item);
            }
          }
        }

        const currentAuthorIds = new Set<string>([
          ...(product.authorIds || []),
          ...(product.authors || [])
            .map((a) => a.authorId || a.id)
            .filter((id): id is string => Boolean(id)),
        ]);

        const scored = Array.from(candidates.values())
          .map((candidate) => {
            let score = 0;
            const candidateAuthorIds = new Set<string>([
              ...(candidate.authorIds || []),
              ...(candidate.authors || [])
                .map((a) => a.authorId || a.id)
                .filter((id): id is string => Boolean(id)),
            ]);
            for (const authorId of candidateAuthorIds) {
              if (currentAuthorIds.has(authorId)) score += 4;
            }
            if (product.categoryId && candidate.categoryId === product.categoryId) {
              score += 3;
            }
            if (product.publisherId && candidate.publisherId === product.publisherId) {
              score += 1;
            }
            return { candidate, score };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 12)
          .map(({ candidate }) => mapProductToCarouselItem(candidate));

        setRelatedBooks(scored);
      } finally {
        if (active) setLoadingRelated(false);
      }
    };

    loadRelatedBooks();
    return () => {
      active = false;
    };
  }, [product, recordView]);

  useEffect(() => {
    const allBundleItems = (product?.skus || []).flatMap((s) => s.bundleItems || []);
    if (allBundleItems.length === 0) {
      setKitComponentProducts({});
      return;
    }

    const uniqueBySkuId = new Map(allBundleItems.map((it) => [it.itemSkuId, it]));
    const initialMap: Record<
      string,
      {
        title: string;
        slug: string;
        coverUrl?: string;
        price?: number;
        promotionalPrice?: number;
      }
    > = {};
    const toFetch: typeof allBundleItems = [];

    for (const item of uniqueBySkuId.values()) {
      const hasRealTitle = Boolean(item.itemTitle && !item.itemTitle.startsWith('Componente '));
      if (item.itemProductSlug && item.itemCoverUrl && hasRealTitle) {
        initialMap[item.itemSkuId] = {
          title: item.itemTitle,
          slug: item.itemProductSlug,
          coverUrl: item.itemCoverUrl,
          price: item.itemPrice,
          promotionalPrice: item.itemPromotionalPrice,
        };
      } else {
        toFetch.push(item);
      }
    }

    setKitComponentProducts(initialMap);
    if (toFetch.length === 0) return;

    let active = true;
    Promise.all(
      toFetch.map(async (item) => {
        try {
          const sku = await catalogApi.getSkuById(item.itemSkuId);
          const prod = await catalogApi.getProductById(sku.productId);
          const coverUrl =
            item.itemCoverUrl ||
            sku.coverUrl ||
            prod.coverUrl ||
            prod.images?.find((img) => img.primary)?.imageUrl ||
            prod.images?.[0]?.imageUrl;
          return [
            item.itemSkuId,
            {
              title: prod.title,
              slug: prod.slug,
              coverUrl,
              price: sku.price,
              promotionalPrice: sku.promotionalPrice,
            },
          ] as const;
        } catch {
          return null;
        }
      })
    ).then((entries) => {
      if (!active) return;
      setKitComponentProducts((prev) => {
        const next = { ...prev };
        for (const entry of entries) {
          if (entry) {
            next[entry[0]] = entry[1];
          }
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [product]);

  const recentBooks = useMemo(
    () => (product ? historyItems.filter((h) => h.id !== product.id) : historyItems),
    [historyItems, product]
  );

  const gallery = useMemo(() => {
    const skuImgs = selectedSku?.images || [];
    if (skuImgs.length > 0) return skuImgs;
    return product?.images || [];
  }, [product, selectedSku]);

  if (isLoading) {
    return <BookDetailSkeleton />;
  }

  if (errorMsg || !product) {
    return (
      <div className="py-16 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-destructive mx-auto" />
        <p className="text-sm text-foreground font-medium">{errorMsg || 'Livro não encontrado.'}</p>
        {loadFailed && (
          <Button size="sm" className="mr-2" onClick={() => setLoadAttempt((n) => n + 1)}>
            Tentar novamente
          </Button>
        )}
        <Link href="/store">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            Voltar para a Loja
          </Button>
        </Link>
      </div>
    );
  }

  const authorNames =
    (product.authors || [])
      .map((a) => a.authorName || a.name)
      .filter(Boolean)
      .join(', ') || 'EDUEM - Editora da UEM';

  const regularPrice = selectedSku?.price || 0;
  const promoPrice = selectedSku?.promotionalPrice;
  const hasPromo =
    promoPrice !== undefined && promoPrice !== null && promoPrice > 0 && promoPrice < regularPrice;
  const effectivePrice = hasPromo ? promoPrice! : regularPrice;
  const offerLabel = distributionLabel(selectedSku);
  const isEbook = isDigitalSku(selectedSku);
  // Um link antigo pode abrir uma variação que a loja já não oferece (ex.: impresso esgotado que virou e-book)
  const offered = offeredSkus(product);
  const formats = selectedSku && !offered.some((s) => s.id === selectedSku.id) ? [selectedSku, ...offered] : offered;
  const extraFiles = !isEbook && selectedSku ? ebookFiles(selectedSku).length : 0;
  const availableStock = selectedSku?.availableStock ?? 0;
  // Fora de venda: a página continua abrindo por links antigos, mas a loja recusa a compra
  const forSale = product.active && selectedSku?.active !== false;
  const canBuy = Boolean(selectedSku) && forSale && (isEbook || availableStock > 0);
  const previewAttachments = (() => {
    const map = new Map<string, { url: string; label: string; fileName?: string }>();
    for (const att of selectedSku?.attachments || []) {
      if (att.kind === 'PREVIEW_PDF' && att.url && !map.has(att.url)) {
        map.set(att.url, {
          url: att.url,
          label: att.label || 'Sumário / Prévia (PDF)',
          fileName: att.fileName,
        });
      }
    }
    for (const legacy of extractPreviewLinksFromCatalogingSheet(selectedSku?.catalogingSheetText)) {
      if (!map.has(legacy.url)) {
        map.set(legacy.url, {
          url: legacy.url,
          label: legacy.label,
        });
      }
    }
    return Array.from(map.values());
  })();
  const cleanCatalogingSheet = sanitizeCatalogingSheetText(selectedSku?.catalogingSheetText);
  const activeBundleItems =
    selectedSku?.bundleItems && selectedSku.bundleItems.length > 0
      ? selectedSku.bundleItems
      : product.skus.find((s) => s.bundleItems && s.bundleItems.length > 0)?.bundleItems || [];
  const isKitProduct = product.productType === 'BUNDLE' || activeBundleItems.length > 0;

  const handleAddToCart = async (goToCheckout = false) => {
    if (!selectedSku) return;
    const added = await addItem(
      {
        skuId: selectedSku.id,
        productId: product.id,
        slug: product.slug,
        skuCode: selectedSku.skuCode,
        title: product.title,
        coverUrl: selectedImageUrl || product.coverUrl || selectedSku.coverUrl,
        bindingType: selectedSku.bindingType,
        unitPrice: effectivePrice,
        catalogPrice: hasPromo ? regularPrice : undefined,
        maxStock: isEbook ? 99 : Math.max(1, availableStock),
      }
    );
    if (goToCheckout && added) {
      closeDrawer(); // incluir abre o carrinho, que ficaria por cima da tela de pagamento
      router.push('/store/checkout');
    }
  };

  const handleSimulateShipping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSku) return;
    setPreviewQuotes(await calculateShipping(zipInput, selectedSku.id));
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Link href="/store" className="hover:text-primary inline-flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" />
          Catálogo
        </Link>
        {product.categoryName && (
          <>
            <span>/</span>
            <span className="text-foreground font-medium">{product.categoryName}</span>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Cover & Gallery */}
        <div className="lg:col-span-5 space-y-3">
          <div className="aspect-[3/4] rounded-2xl border border-border bg-white dark:bg-zinc-900 overflow-hidden flex items-center justify-center p-4 shadow-sm">
            {selectedImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={selectedImageUrl}
                alt={product.title}
                className="w-full h-full object-contain"
              />
            ) : (
              <BookOpen className="w-20 h-20 text-muted-foreground opacity-30" />
            )}
          </div>

          {gallery.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {gallery.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImageUrl(img.imageUrl)}
                  className={`w-16 h-20 rounded-lg border overflow-hidden shrink-0 bg-white dark:bg-zinc-900 ${
                    selectedImageUrl === img.imageUrl
                      ? 'border-primary ring-2 ring-primary/30'
                      : 'border-border'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.imageUrl} alt={product.title} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Metadata, Formats, Price, Shipping & Buy */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {isKitProduct && (
                <Badge className="bg-purple-600 hover:bg-purple-600 text-white text-xs gap-1">
                  <Boxes className="w-3.5 h-3.5" />
                  Kit
                </Badge>
              )}
              {product.subtitle && (
                <Badge variant="secondary" className="text-xs">
                  {product.subtitle}
                </Badge>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              {product.title}
            </h1>
            <p className="text-sm text-muted-foreground">
              Por <strong className="text-foreground">{authorNames}</strong> •{' '}
              {product.publisherName || 'EDUEM - Editora da UEM'}
            </p>
          </div>

          {/* SKU Selector */}
          {formats.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {formats.length > 1 ? 'Escolha o formato' : 'Formato'}
              </span>
              <div className="flex flex-wrap gap-2">
                {formats.map((sku) => {
                  const active = selectedSku?.id === sku.id;
                  const skuHasPromo =
                    sku.promotionalPrice !== undefined &&
                    sku.promotionalPrice !== null &&
                    sku.promotionalPrice > 0 &&
                    sku.promotionalPrice < sku.price;
                  const skuFinalPrice = skuHasPromo ? sku.promotionalPrice! : sku.price;

                  return (
                    <button
                      key={sku.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedSku(sku);
                        setPreviewQuotes([]);
                        if (sku.coverUrl) setSelectedImageUrl(sku.coverUrl);
                      }}
                      className={`px-3.5 py-2 rounded-xl border text-left text-xs transition-all ${
                        active
                          ? 'border-primary bg-primary/10 ring-1 ring-primary'
                          : 'border-border bg-card hover:bg-muted/50'
                      }`}
                    >
                      <div className="font-semibold text-foreground flex items-center gap-1.5">
                        {skuFormatLabel(sku)}
                        {isDigitalSku(sku) && sku.ebookMetadata && (
                          <Badge variant="secondary" className="text-[9px] py-0 px-1">
                            {sku.ebookMetadata.fileFormat}
                          </Badge>
                        )}
                      </div>
                      <div className="text-primary font-bold mt-0.5">
                        {distributionLabel(sku) ||
                          (skuFinalPrice > 0 ? formatCurrencyBRL(skuFinalPrice) : 'Gratuito')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Kit Items Section */}
          {activeBundleItems.length > 0 && (
            <Card className="border-purple-500/25 bg-purple-500/5">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Boxes className="w-4 h-4 text-purple-600" />
                    Fazem parte deste kit:
                  </h2>
                  <Badge variant="outline" className="text-[11px]">
                    {activeBundleItems.length} {activeBundleItems.length === 1 ? 'item' : 'itens'}
                  </Badge>
                </div>
                <ul className="divide-y divide-border/70 rounded-lg border border-border bg-card overflow-hidden">
                  {activeBundleItems.map((item) => {
                    const matched = kitComponentProducts[item.itemSkuId];
                    const coverUrl = item.itemCoverUrl || matched?.coverUrl;
                    const resolvedTitle =
                      item.itemTitle && !item.itemTitle.startsWith('Componente ')
                        ? item.itemTitle
                        : matched?.title || item.itemTitle || item.itemSkuCode;
                    const itemSlug = item.itemProductSlug || matched?.slug;
                    const regularItemPrice = matched?.price ?? item.itemPrice ?? 0;
                    const promoItemPrice =
                      item.itemPromotionalPrice ?? matched?.promotionalPrice;
                    const hasItemPromo =
                      promoItemPrice !== undefined &&
                      promoItemPrice !== null &&
                      promoItemPrice > 0 &&
                      promoItemPrice < regularItemPrice;

                    const rowContent = (
                      <>
                        <div className="flex items-center gap-3 min-w-0">
                          {coverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={coverUrl}
                              alt={resolvedTitle}
                              className="w-11 h-14 object-cover rounded border border-border shrink-0 bg-white dark:bg-zinc-900"
                            />
                          ) : (
                            <div className="w-11 h-14 rounded border border-dashed border-border bg-muted/40 flex items-center justify-center text-muted-foreground shrink-0">
                              <BookOpen className="w-4 h-4 opacity-50" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground leading-snug group-hover:text-primary transition-colors">
                              {item.quantity > 1 && (
                                <span className="text-purple-600 mr-1.5">{item.quantity}x</span>
                              )}
                              <span>{resolvedTitle}</span>
                            </div>
                            <span className="text-[11px] text-muted-foreground font-mono block mt-0.5">
                              SKU: {item.itemSkuCode}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            {hasItemPromo ? (
                              <>
                                <span className="text-[10px] text-muted-foreground line-through block">
                                  Preço de Capa: {formatCurrencyBRL(regularItemPrice)}
                                </span>
                                <span className="font-bold text-foreground">
                                  {formatCurrencyBRL(promoItemPrice!)}
                                </span>
                              </>
                            ) : regularItemPrice > 0 ? (
                              <span className="font-bold text-foreground">
                                {formatCurrencyBRL(regularItemPrice)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground font-medium">Gratuito</span>
                            )}
                            {item.fiscalAllocatedAmount !== undefined &&
                              item.fiscalAllocatedAmount > 0 && (
                                <span className="text-[10px] text-muted-foreground block">
                                  No kit: {formatCurrencyBRL(item.fiscalAllocatedAmount)}
                                </span>
                              )}
                          </div>
                          {itemSlug && (
                            <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary shrink-0" />
                          )}
                        </div>
                      </>
                    );

                    return (
                      <li key={item.itemSkuId}>
                        {itemSlug ? (
                          <Link
                            href={`/store/products/${itemSlug}`}
                            className="p-3 flex items-center justify-between gap-3 text-xs hover:bg-muted/40 transition-colors group"
                          >
                            {rowContent}
                          </Link>
                        ) : (
                          <div className="p-3 flex items-center justify-between gap-3 text-xs">
                            {rowContent}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* Price & Stock Card */}
          <Card>
            <CardContent className="p-5 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  {hasPromo && !offerLabel && (
                    <span className="text-sm text-muted-foreground line-through block">
                      Preço de Capa: {formatCurrencyBRL(regularPrice)}
                    </span>
                  )}
                  {effectivePrice > 0 && (
                    <span className="text-xs font-medium text-muted-foreground block">
                      {hasPromo ? 'Preço Promocional' : 'Preço de Capa'}
                    </span>
                  )}
                  <div className="text-3xl font-extrabold text-foreground">
                    {offerLabel || (effectivePrice > 0 ? formatCurrencyBRL(effectivePrice) : 'Gratuito')}
                  </div>
                </div>

                <div className="text-xs">
                  {!forSale ? (
                    <Badge variant="destructive">Fora de venda</Badge>
                  ) : isEbook ? (
                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1">
                      <FileText className="w-3.5 h-3.5" />
                      {selectedSku?.distribution === 'DOACAO' ? 'Livro digital' : 'Download imediato'} (
                      {selectedSku?.ebookMetadata?.fileFormat || 'Digital'}
                      {ebookFiles(selectedSku!).length > 1 && `, ${ebookFiles(selectedSku!).length} arquivos`})
                    </Badge>
                  ) : availableStock > 0 ? (
                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {availableStock} unidade(s) em estoque
                    </Badge>
                  ) : (
                    <Badge variant="destructive">Indisponível no estoque</Badge>
                  )}
                </div>
              </div>

              {ownedSkuId && ownedSkuId === selectedSku?.id && selectedSku.distribution !== 'DOWNLOAD_GRATUITO' && (
                <div className="space-y-2">
                  <EbookDownload key={selectedSku.id} sku={selectedSku} className="w-full">
                    {isEbook ? 'Baixar e-book' : 'Baixar material do livro'}
                  </EbookDownload>
                  <p className="text-xs text-muted-foreground">{isEbook ? 'Este livro já está liberado' : 'O material extra deste livro já está liberado'} na sua conta.</p>
                </div>
              )}

              {offerLabel ? (
                <div className="space-y-2">
                  {selectedSku!.distribution === 'DOACAO' ? (
                    canBuy ? (
                      <Link href={`/store/donation?livro=${product.slug}&sku=${selectedSku!.id}`} className="block">
                        <Button className="w-full">Solicitar doação</Button>
                      </Link>
                    ) : (
                      <Button className="w-full" disabled>
                        Solicitar doação
                      </Button>
                    )
                  ) : isAuthenticated ? (
                    <EbookDownload key={selectedSku!.id} sku={selectedSku!} className="w-full" disabled={!forSale}>
                      Baixar de graça
                    </EbookDownload>
                  ) : (
                    <Link href="/login" className="block">
                      <Button className="w-full">Entrar para baixar de graça</Button>
                    </Link>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {selectedSku!.distribution === 'DOACAO'
                      ? 'O livro é gratuito. A loja analisa a solicitação antes de enviar.'
                      : 'O arquivo é gratuito para quem tem conta na loja.'}
                  </p>
                </div>
              ) : (
              <div className="flex flex-col sm:flex-row gap-3">
                <Button
                  className="flex-1"
                  disabled={!canBuy}
                  onClick={() => handleAddToCart(false)}
                >
                  <ShoppingCart className="w-4 h-4 mr-2" />
                  Adicionar ao Carrinho
                </Button>
                <Button
                  variant="secondary"
                  className="flex-1"
                  disabled={!canBuy}
                  onClick={() => handleAddToCart(true)}
                >
                  <Zap className="w-4 h-4 mr-2" />
                  Comprar Agora
                </Button>
              </div>
              )}

              {isEbook && forSale && !offerLabel && ownedSkuId !== selectedSku?.id && (
                <p className="text-xs text-muted-foreground">
                  Livro digital: nada é enviado pelos correios. O arquivo fica liberado nesta página, para a sua conta, depois do
                  pagamento.
                </p>
              )}
              {extraFiles > 0 && ownedSkuId !== selectedSku?.id && (
                <p className="text-xs text-muted-foreground">
                  Livro impresso com material extra em PDF, liberado nesta página para quem compra. O material não
                  substitui o livro.
                </p>
              )}

              {previewAttachments.length > 0 && (
                <div className="pt-2 border-t border-border flex flex-wrap gap-2">
                  {previewAttachments.map((att) => (
                    <a
                      key={att.url}
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={att.fileName || att.label}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/5 hover:bg-primary/10 px-3 py-1.5 text-xs text-primary font-medium transition-colors"
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      Visualizar {previewAttachments.length > 1 && att.fileName ? previewName(att.fileName) : att.label}
                    </a>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Shipping Simulator */}
          {!isEbook && !offerLabel && canBuy && (
            <Card>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Truck className="w-4 h-4 text-primary" />
                  Calcular Frete e Prazo de Entrega
                </div>
                <form onSubmit={handleSimulateShipping} className="flex gap-2">
                  <Input
                    value={zipInput}
                    onChange={(e) => setZipInput(formatCEP(e.target.value))}
                    placeholder="Digite seu CEP (00000-000)"
                    className="h-9 text-xs font-mono max-w-xs"
                    maxLength={9}
                  />
                  <Button type="submit" size="sm" variant="outline" isLoading={shippingLoading}>
                    Simular
                  </Button>
                </form>
                {previewQuotes.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {previewQuotes
                      .filter((q) => q.available)
                      .map((q) => (
                        <div
                          key={`${q.carrier}-${q.service}`}
                          className="p-2.5 rounded-lg border border-border bg-muted/30 text-xs flex justify-between items-center"
                        >
                          <div>
                            <div className="font-semibold">{q.name}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {q.deliveryDays === 0 ? 'Imediato' : `${q.deliveryDays} dia(s) úteis`}
                            </div>
                          </div>
                          <span className="font-bold">
                            {q.price === 0 ? 'Grátis' : formatCurrencyBRL(q.price)}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Synopsis & Technical Specs */}
          {product.synopsis && (
            <div className="space-y-2">
              <h2 className="text-base font-bold text-foreground">Sinopse</h2>
              <p className="text-sm text-muted-foreground whitespace-pre-line leading-relaxed">
                {product.synopsis}
              </p>
            </div>
          )}

          {selectedSku && (
            <Card>
              <CardContent className="p-5 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                  Ficha Técnica
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-muted-foreground block">Código SKU</span>
                    <span className="font-mono font-semibold">{selectedSku.skuCode}</span>
                  </div>
                  {selectedSku.isbn && (
                    <div>
                      <span className="text-muted-foreground block">ISBN</span>
                      <span className="font-mono font-semibold">{selectedSku.isbn}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-muted-foreground block">Formato</span>
                    <span className="font-semibold">{skuFormatLabel(selectedSku)}</span>
                  </div>
                  {selectedSku.editionYear && (
                    <div>
                      <span className="text-muted-foreground block">Ano</span>
                      <span className="font-semibold">{selectedSku.editionYear}</span>
                    </div>
                  )}
                  {selectedSku.pages && (
                    <div>
                      <span className="text-muted-foreground block">Páginas</span>
                      <span className="font-semibold">{selectedSku.pages} p.</span>
                    </div>
                  )}
                  {selectedSku.weightGrams > 0 && (
                    <div>
                      <span className="text-muted-foreground block">Peso</span>
                      <span className="font-semibold">{selectedSku.weightGrams} g</span>
                    </div>
                  )}
                </div>

                {cleanCatalogingSheet && (
                  <div className="pt-3 border-t border-border text-xs text-muted-foreground whitespace-pre-line">
                    {cleanCatalogingSheet}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Related Books & Browsing History Carousels */}
      {(loadingRelated || relatedBooks.length > 0 || (mounted && recentBooks.length > 0)) && (
        <div className="pt-8 border-t border-border space-y-10">
          <BookCarouselShelf
            variant="detailed"
            title="Livros relacionados a este item"
            items={relatedBooks}
            isLoading={loadingRelated}
          />

          {mounted && recentBooks.length > 0 && (
            <BookCarouselShelf
              variant="compact"
              title="Seu histórico de navegação"
              items={recentBooks}
              actionLabel="Limpar histórico"
              onActionClick={clearHistory}
              onRemoveItem={removeHistoryItem}
            />
          )}
        </div>
      )}
    </div>
  );
}
