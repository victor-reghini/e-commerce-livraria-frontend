'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cartSignature, cartSubtotal, sameShipping, useCartStore } from '@/lib/stores/cartStore';
import { isDigitalSku } from '@/lib/utils/catalogHelpers';
import { formatCEP, formatCurrencyBRL } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  X,
  ShoppingCart,
  Trash2,
  BookOpen,
  Truck,
  ArrowRight,
  Plus,
  Minus,
} from 'lucide-react';

export function CartDrawer() {
  const router = useRouter();
  const {
    items,
    isDrawerOpen,
    closeDrawer,
    updateQuantity,
    removeItem,
    shippingZip,
    shippingQuotes,
    selectedShipping,
    calculateShipping,
    selectShipping,
    isLoading,
    error,
    addError,
  } = useCartStore();

  const [zipInput, setZipInput] = useState(shippingZip);
  // Ao recarregar a página, o CEP guardado no aparelho só chega depois do primeiro render
  useEffect(() => {
    setZipInput((current) => current || shippingZip);
  }, [shippingZip]);

  // Quem já informou o CEP vê o frete recalculado quando o carrinho muda
  const itemsKey = cartSignature(items);
  useEffect(() => {
    if (!isDrawerOpen || !itemsKey || shippingZip.replace(/\D/g, '').length !== 8) return;
    const timer = setTimeout(() => calculateShipping(shippingZip), 500);
    return () => clearTimeout(timer);
  }, [isDrawerOpen, itemsKey, shippingZip, calculateShipping]);

  if (!isDrawerOpen) return null;

  const allDigital = items.every(isDigitalSku);
  const subtotal = cartSubtotal(items);
  const totalItems = items.reduce((acc, item) => acc + item.quantity, 0);
  // Sem cotação atual, o frete guardado de antes não vale como preço
  const quotedShipping = shippingQuotes.find((q) => sameShipping(q, selectedShipping)) ?? null;
  const shippingCost = quotedShipping?.price ?? 0;
  const total = subtotal + shippingCost;

  const handleCalculateShipping = async (e: React.FormEvent) => {
    e.preventDefault();
    await calculateShipping(zipInput);
  };

  const handleCheckout = () => {
    closeDrawer();
    router.push('/store/checkout');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
      <div
        className="flex-1"
        onClick={closeDrawer}
        aria-hidden="true"
      />
      <aside className="w-full max-w-md bg-card border-l border-border h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="h-16 px-5 border-b border-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-primary" />
            <h2 className="font-bold text-base text-foreground">
              Meu Carrinho ({totalItems})
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            className="p-1.5 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Fechar carrinho"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Items List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {addError && (
            <p role="alert" className="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-xs text-destructive">
              {addError}
            </p>
          )}
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3 text-muted-foreground">
              <ShoppingCart className="w-12 h-12 opacity-30" />
              <p className="text-sm font-medium text-foreground">Seu carrinho está vazio</p>
              <p className="text-xs max-w-xs">
                Explore o catálogo da livraria e adicione livros físicos ou e-books para continuar.
              </p>
              <Button size="sm" variant="outline" onClick={closeDrawer}>
                Continuar comprando
              </Button>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.skuId}
                    className="flex gap-3 p-3 rounded-xl border border-border bg-background/60"
                  >
                    <Link
                      href={`/store/products/${item.slug}`}
                      onClick={closeDrawer}
                      className="w-14 h-20 rounded border border-border bg-muted overflow-hidden shrink-0 flex items-center justify-center"
                    >
                      {item.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.coverUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <BookOpen className="w-5 h-5 text-muted-foreground opacity-40" />
                      )}
                    </Link>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            href={`/store/products/${item.slug}`}
                            onClick={closeDrawer}
                            className="text-xs font-semibold text-foreground line-clamp-2 hover:text-primary"
                          >
                            {item.title}
                          </Link>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="text-[10px] font-mono text-muted-foreground">
                              {item.skuCode}
                            </span>
                            {isDigitalSku(item) && (
                              <Badge variant="secondary" className="text-[9px] py-0 px-1">
                                E-book
                              </Badge>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.skuId)}
                          className="text-muted-foreground hover:text-destructive p-1"
                          title="Remover item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center border border-border rounded-md bg-card">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.skuId, item.quantity - 1)}
                            className="px-2 py-1 hover:bg-muted text-foreground"
                            aria-label="Diminuir quantidade"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2.5 text-xs font-semibold">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.skuId, item.quantity + 1)}
                            className="px-2 py-1 hover:bg-muted text-foreground"
                            aria-label="Aumentar quantidade"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="text-right">
                          {item.catalogPrice !== undefined && item.catalogPrice > item.unitPrice && (
                            <span className="block text-[10px] text-muted-foreground line-through">
                              {formatCurrencyBRL(item.catalogPrice * item.quantity)}
                            </span>
                          )}
                          <span className="text-sm font-bold text-foreground">
                            {formatCurrencyBRL(item.unitPrice * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {allDigital ? (
                <p className="p-3.5 rounded-xl border border-border bg-muted/30 text-xs text-muted-foreground">
                  Só livros digitais: não há envio nem frete. Os arquivos ficam na sua conta depois do pagamento.
                </p>
              ) : (
                <div className="p-3.5 rounded-xl border border-border bg-muted/30 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <Truck className="w-4 h-4 text-primary" />
                    <span>Simulador de Frete</span>
                  </div>
                  <form onSubmit={handleCalculateShipping} className="flex gap-2">
                    <Input
                      value={zipInput}
                      onChange={(e) => setZipInput(formatCEP(e.target.value))}
                      placeholder="00000-000"
                      className="h-9 text-xs font-mono"
                      maxLength={9}
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="secondary"
                      isLoading={isLoading}
                      className="h-9 text-xs shrink-0"
                    >
                      Calcular
                    </Button>
                  </form>

                  {error && <p className="text-xs text-destructive">{error}</p>}

                  {shippingQuotes.length > 0 && (
                    <div className="space-y-1.5">
                      {shippingQuotes.map((quote) => {
                        const isSelected =
                          selectedShipping?.carrier === quote.carrier &&
                          selectedShipping?.service === quote.service;
                        return (
                          <button
                            key={`${quote.carrier}-${quote.service}`}
                            type="button"
                            disabled={!quote.available}
                            onClick={() => selectShipping(quote)}
                            className={`w-full text-left p-2.5 rounded-lg border text-xs flex items-center justify-between transition-colors ${
                              isSelected
                                ? 'border-primary bg-primary/10 text-foreground'
                                : 'border-border bg-card hover:bg-muted/60 text-foreground'
                            } ${!quote.available ? 'opacity-50 cursor-not-allowed' : ''}`}
                          >
                            <div>
                              <div className="font-semibold">{quote.name}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {quote.available
                                  ? quote.deliveryDays === 0
                                    ? 'Retirada imediata'
                                    : `Prazo estimado: ${quote.deliveryDays} dia(s) úteis`
                                  : quote.error || 'Indisponível para este CEP'}
                              </div>
                            </div>
                            <span className="font-bold">
                              {quote.price === 0 ? 'Grátis' : formatCurrencyBRL(quote.price)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Totals */}
        {items.length > 0 && (
          <div className="p-5 border-t border-border bg-muted/20 space-y-3 shrink-0">
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span>{formatCurrencyBRL(subtotal)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>
                  {allDigital ? 'Entrega digital' : `Frete (${quotedShipping?.name || 'a calcular'})`}
                </span>
                <span>
                  {quotedShipping || allDigital
                    ? shippingCost === 0
                      ? 'Grátis'
                      : formatCurrencyBRL(shippingCost)
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-foreground pt-1 border-t border-border">
                <span>Total</span>
                <span>{formatCurrencyBRL(total)}</span>
              </div>
            </div>

            <Button className="w-full" onClick={handleCheckout}>
              Finalizar Compra
              <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          </div>
        )}
      </aside>
    </div>
  );
}
