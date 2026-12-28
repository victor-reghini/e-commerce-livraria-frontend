'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import { distributionLabel } from '@/lib/utils/catalogHelpers';
import type { Product } from '@/types/catalog';

export interface CarouselBookItem {
  id: string;
  slug: string;
  title: string;
  coverUrl?: string;
  authorNames: string;
  price: number;
  promotionalPrice?: number;
  isEbook?: boolean;
  bindingType?: string;
  /** "Para doação" ou "Download gratuito", no lugar do preço */
  offerLabel?: string | null;
}

interface BookCarouselShelfProps {
  title: string;
  subtitle?: string;
  items: CarouselBookItem[];
  variant: 'detailed' | 'compact';
  actionLabel?: string;
  onActionClick?: () => void;
  onRemoveItem?: (id: string) => void;
  isLoading?: boolean;
}

/**
 * Converte um produto do catálogo para o modelo exibido nos carrosséis da loja.
 */
export function mapProductToCarouselItem(book: Product): CarouselBookItem {
  const primarySku = book.skus?.[0];
  const authorNames =
    (book.authors || [])
      .map((a) => a.authorName || a.name)
      .filter(Boolean)
      .join(', ') || 'EDUEM - Editora da UEM';

  return {
    id: book.id,
    slug: book.slug,
    title: book.title,
    coverUrl: book.coverUrl || primarySku?.coverUrl,
    authorNames,
    price: primarySku?.price ?? 0,
    promotionalPrice: primarySku?.promotionalPrice,
    isEbook: Boolean(primarySku?.isEbook || primarySku?.ebookMetadata),
    bindingType: primarySku?.bindingType,
    offerLabel: distributionLabel(primarySku),
  };
}

export function BookCarouselShelf({
  title,
  subtitle,
  items,
  variant,
  actionLabel,
  onActionClick,
  onRemoveItem,
  isLoading = false,
}: BookCarouselShelfProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const handleResize = () => updateScrollButtons();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [items, isLoading, updateScrollButtons]);

  const scrollTrack = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const distance = Math.max(260, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: direction * distance, behavior: 'smooth' });
  };

  if (!isLoading && items.length === 0) {
    return null;
  }

  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">{title}</h2>
        {subtitle && <span className="text-xs text-muted-foreground">{subtitle}</span>}
        {actionLabel && onActionClick && (
          <button
            type="button"
            onClick={onActionClick}
            className="text-xs font-medium text-primary hover:underline cursor-pointer"
          >
            {actionLabel}
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className={`${
                variant === 'detailed' ? 'w-[168px] sm:w-[192px] h-72' : 'w-[118px] sm:w-[134px] h-52'
              } shrink-0 rounded-xl border border-border bg-muted/40 animate-pulse`}
            />
          ))}
        </div>
      ) : (
        <div className="relative group">
          {canScrollLeft && (
            <button
              type="button"
              aria-label="Livros anteriores"
              onClick={() => scrollTrack(-1)}
              className="hidden sm:flex items-center justify-center w-10 h-12 rounded-lg border border-border bg-card/95 backdrop-blur shadow-md text-foreground hover:bg-muted transition-all absolute left-1 top-1/2 -translate-y-1/2 z-10 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {canScrollRight && (
            <button
              type="button"
              aria-label="Próximos livros"
              onClick={() => scrollTrack(1)}
              className="hidden sm:flex items-center justify-center w-10 h-12 rounded-lg border border-border bg-card/95 backdrop-blur shadow-md text-foreground hover:bg-muted transition-all absolute right-1 top-1/2 -translate-y-1/2 z-10 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}

          <div
            ref={trackRef}
            onScroll={updateScrollButtons}
            className="flex gap-4 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {items.map((item) => {
              const hasPromo =
                item.promotionalPrice !== undefined &&
                item.promotionalPrice !== null &&
                item.promotionalPrice > 0 &&
                item.promotionalPrice < item.price;
              const effectivePrice = hasPromo ? item.promotionalPrice! : item.price;
              const discountPct =
                hasPromo && item.price > 0
                  ? Math.round(((item.price - effectivePrice) / item.price) * 100)
                  : 0;

              if (variant === 'compact') {
                return (
                  <div
                    key={item.id}
                    className="w-[118px] sm:w-[134px] shrink-0 group/item relative flex flex-col gap-1.5"
                  >
                    {onRemoveItem && (
                      <button
                        type="button"
                        aria-label={`Remover ${item.title} do histórico`}
                        onClick={() => onRemoveItem(item.id)}
                        className="opacity-0 group-hover/item:opacity-100 focus:opacity-100 transition-opacity absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-background/90 border border-border shadow-sm flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <Link
                      href={`/store/products/${item.slug}`}
                      className="h-40 sm:h-44 rounded-lg border border-border bg-white dark:bg-zinc-900 overflow-hidden flex items-center justify-center p-2 hover:border-primary/60 transition-colors"
                    >
                      {item.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.coverUrl}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-contain group-hover/item:scale-[1.02] transition-transform"
                        />
                      ) : (
                        <BookOpen className="w-9 h-9 text-muted-foreground opacity-35" />
                      )}
                    </Link>

                    <Link
                      href={`/store/products/${item.slug}`}
                      title={item.title}
                      className="text-xs font-medium text-foreground hover:text-primary line-clamp-1 leading-tight"
                    >
                      {item.title}
                    </Link>
                    <span className="text-xs font-bold text-foreground">
                      {effectivePrice > 0 ? formatCurrencyBRL(effectivePrice) : 'Gratuito'}
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={item.id}
                  className="w-[168px] sm:w-[192px] shrink-0 rounded-xl border border-border bg-card p-3 flex flex-col gap-2.5 hover:shadow-md transition-shadow"
                >
                  <Link
                    href={`/store/products/${item.slug}`}
                    className="h-48 rounded-lg bg-white dark:bg-zinc-900 border border-border/60 overflow-hidden flex items-center justify-center p-2"
                  >
                    {item.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.coverUrl}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-contain hover:scale-[1.03] transition-transform"
                      />
                    ) : (
                      <BookOpen className="w-10 h-10 text-muted-foreground opacity-35" />
                    )}
                  </Link>

                  <div className="flex-1 flex flex-col gap-1">
                    <Link
                      href={`/store/products/${item.slug}`}
                      title={item.title}
                      className="text-xs sm:text-sm font-medium text-primary hover:underline line-clamp-2 leading-snug"
                    >
                      {item.title}
                    </Link>
                    <p className="text-[11px] text-muted-foreground line-clamp-1" title={item.authorNames}>
                      {item.authorNames}
                    </p>
                  </div>

                  <div className="pt-1 border-t border-border/60 space-y-0.5">
                    {hasPromo && !item.offerLabel ? (
                      <>
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          {discountPct > 0 && (
                            <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                              -{discountPct}%
                            </span>
                          )}
                          <span className="text-sm sm:text-base font-extrabold text-foreground">
                            {formatCurrencyBRL(effectivePrice)}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground line-through">
                          Preço de Capa: {formatCurrencyBRL(item.price)}
                        </div>
                      </>
                    ) : (
                      <span className="text-sm sm:text-base font-extrabold text-foreground">
                        {item.offerLabel || (effectivePrice > 0 ? formatCurrencyBRL(effectivePrice) : 'Gratuito')}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
