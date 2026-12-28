'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { cartSignature, cartSubtotal, sameShipping, useCartStore } from '@/lib/stores/cartStore';
import { useAuthStore } from '@/lib/stores/authStore';
import { ecommerceApi } from '@/lib/api/ecommerce';
import { formatCEP, formatCurrencyBRL, formatDate } from '@/lib/utils/formatters';
import {
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  generatePagarmeCardToken,
  isValidLuhn,
} from '@/lib/utils/cardValidation';
import type { EcommercePaymentMethod, Order } from '@/types/ecommerce';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  CreditCard,
  FileText,
  Lock,
  QrCode,
  RefreshCw,
  ShoppingBag,
  Truck,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';

function extractErr(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const data = (err as { response?: { data?: { message?: string } } }).response?.data;
    if (data?.message) return data.message;
  }
  return fallback;
}

export default function CheckoutPage() {
  const { user, isAuthenticated } = useAuthStore();
  const {
    sessionId,
    items,
    shippingZip,
    shippingQuotes,
    selectedShipping,
    calculateShipping,
    error: cartError,
    selectShipping,
    clearCart,
    isLoading: cartLoading,
  } = useCartStore();

  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerDocument, setCustomerDocument] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [zipCode, setZipCode] = useState(shippingZip || '');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [stateUf, setStateUf] = useState('PR');
  const [notes, setNotes] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<EcommercePaymentMethod>('PIX');
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [installments, setInstallments] = useState(1);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [isPollingPix, setIsPollingPix] = useState(false);

  // Ao recarregar a página, o usuário e o CEP guardados no aparelho só chegam depois do primeiro render
  useEffect(() => {
    setCustomerName((current) => current || user?.name || '');
    setCustomerEmail((current) => current || user?.email || '');
  }, [user?.name, user?.email]);
  useEffect(() => {
    setZipCode((current) => current || shippingZip);
  }, [shippingZip]);

  const subtotal = cartSubtotal(items);
  // Sem cotação atual, o frete guardado de antes não vale como preço
  const quotedShipping = shippingQuotes.find((q) => sameShipping(q, selectedShipping)) ?? null;
  const shippingCost = quotedShipping?.price ?? 0;
  const totalAmount = subtotal + shippingCost;

  const cleanCardDigits = cardNumber.replace(/\D/g, '');
  const cardBrand = detectCardBrand(cleanCardDigits);
  const cardLuhnOk = cleanCardDigits.length >= 13 && isValidLuhn(cleanCardDigits);

  // Recalcula o frete ao abrir, ao completar o CEP e sempre que o CEP ou o carrinho mudar
  const cleanZip = zipCode.replace(/\D/g, '');
  const itemsKey = cartSignature(items);
  useEffect(() => {
    if (cleanZip.length === 8 && itemsKey) {
      calculateShipping(cleanZip);
    }
  }, [cleanZip, itemsKey, calculateShipping]);

  // Poll PIX status automatically when authenticated
  useEffect(() => {
    if (!completedOrder || !isAuthenticated) return;
    const isPixPending =
      completedOrder.payments?.some((p) => p.paymentMethod === 'PIX' && p.status === 'PENDENTE') &&
      completedOrder.status === 'AGUARDANDO_PAGAMENTO';
    if (!isPixPending) return;

    setIsPollingPix(true);
    const interval = setInterval(async () => {
      try {
        const refreshed = await ecommerceApi.getOrder(completedOrder.id);
        setCompletedOrder(refreshed);
        if (refreshed.status !== 'AGUARDANDO_PAGAMENTO') {
          setIsPollingPix(false);
          clearInterval(interval);
        }
      } catch {
        // Interrompe silenciosamente se não autorizado
      }
    }, 5000);

    return () => {
      clearInterval(interval);
      setIsPollingPix(false);
    };
  }, [completedOrder, isAuthenticated]);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedLabel(label);
    setTimeout(() => setCopiedLabel(null), 2000);
  };

  const handleSubmitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (items.length === 0) {
      setErrorMsg('Seu carrinho está vazio.');
      return;
    }

    if (paymentMethod === 'CREDIT_CARD') {
      if (!cardLuhnOk) {
        setErrorMsg('Número de cartão inválido (reprovado na verificação Luhn).');
        return;
      }
      if (cardExpiry.length < 5 || cardCvv.length < 3 || !cardHolder.trim()) {
        setErrorMsg('Preencha todos os dados do cartão de crédito.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      // Cota de novo com os preços atuais: só segue se o total for o que está na tela
      const quotes = await calculateShipping(zipCode);
      const current = useCartStore.getState();
      const chosenQuote = quotes.find((q) => q.available && sameShipping(q, quotedShipping));
      if (!chosenQuote) {
        setErrorMsg(current.error || 'Confira a opção de frete no resumo e confirme novamente.');
        return;
      }
      const finalTotal = Number((cartSubtotal(current.items) + chosenQuote.price).toFixed(2));
      if (finalTotal !== Number(totalAmount.toFixed(2))) {
        setErrorMsg(
          `O valor da compra mudou de ${formatCurrencyBRL(totalAmount)} para ${formatCurrencyBRL(finalTotal)}. Confira o resumo e confirme novamente.`
        );
        return;
      }
      const order = await ecommerceApi.checkout({
        sessionId,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerDocument: customerDocument.replace(/\D/g, ''),
        customerPhone: customerPhone.trim() || undefined,
        shippingAddress: {
          street: street.trim(),
          number: number.trim(),
          complement: complement.trim() || undefined,
          neighborhood: neighborhood.trim(),
          city: city.trim(),
          state: stateUf.trim().toUpperCase().slice(0, 2),
          zipCode: zipCode.replace(/\D/g, ''),
        },
        shippingCarrier: chosenQuote.carrier,
        shippingService: chosenQuote.service,
        paymentMethod,
        installments: paymentMethod === 'CREDIT_CARD' ? installments : 1,
        cardToken:
          paymentMethod === 'CREDIT_CARD' ? generatePagarmeCardToken(cleanCardDigits) : undefined,
        notes: notes.trim() || undefined,
        expectedTotal: finalTotal,
      });

      setCompletedOrder(order);
      await clearCart();
    } catch (err) {
      setErrorMsg(extractErr(err, 'Falha ao finalizar pedido no checkout.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (completedOrder) {
    const pay = completedOrder.payments?.[0];
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <h1 className="text-xl font-bold text-foreground">
                  Pedido {completedOrder.orderNumber} realizado!
                </h1>
                <p className="text-xs text-muted-foreground mt-1">
                  Status atual: <strong>{completedOrder.status}</strong> • Total:{' '}
                  <strong>{formatCurrencyBRL(completedOrder.totalAmount)}</strong>
                </p>
              </div>
            </div>
            <Link href="/store/account">
              <Button size="sm">Meus Pedidos & E-books</Button>
            </Link>
          </CardContent>
        </Card>

        {pay?.paymentMethod === 'PIX' && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-emerald-500" />
                  Pagamento via PIX
                </CardTitle>
                <Badge variant={pay.status === 'PAGO' ? 'default' : 'secondary'}>
                  {pay.status}
                </Badge>
              </div>
              <CardDescription className="text-xs">
                {isPollingPix
                  ? 'Aguardando confirmação automática em tempo real...'
                  : 'Utilize o QR Code ou código Copia e Cola abaixo para pagar no aplicativo do banco.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {pay.pixQrCode && pay.pixQrCode.startsWith('http') && (
                <div className="flex justify-center p-4 bg-white rounded-xl border border-border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pay.pixQrCode} alt="QR Code PIX" className="w-44 h-44 object-contain" />
                </div>
              )}

              {(() => {
                const pixCopyCode =
                  pay.pixCopiaCola ||
                  (pay.pixQrCode && !pay.pixQrCode.startsWith('http') ? pay.pixQrCode : '');
                if (!pixCopyCode) return null;
                return (
                  <div className="space-y-1.5">
                    <Label className="text-xs">PIX Copia e Cola</Label>
                    <div className="flex gap-2">
                      <Input
                        readOnly
                        value={pixCopyCode}
                        className="font-mono text-xs"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleCopy(pixCopyCode, 'PIX')}
                      >
                        <Copy className="w-4 h-4 mr-1" />
                        {copiedLabel === 'PIX' ? 'Copiado' : 'Copiar'}
                      </Button>
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </Card>
        )}

        {pay?.paymentMethod === 'BOLETO' && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-500" />
                Boleto Bancário Gerado
              </CardTitle>
              <CardDescription className="text-xs">
                Vencimento: {pay.boletoDueDate ? formatDate(pay.boletoDueDate) : 'Em 3 dias úteis'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {pay.boletoBarcode && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Linha Digitável</Label>
                  <div className="flex gap-2">
                    <Input readOnly value={pay.boletoBarcode} className="font-mono text-xs" />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleCopy(pay.boletoBarcode || '', 'BOLETO')}
                    >
                      <Copy className="w-4 h-4 mr-1" />
                      {copiedLabel === 'BOLETO' ? 'Copiado' : 'Copiar'}
                    </Button>
                  </div>
                </div>
              )}
              {pay.boletoUrl && (
                <a href={pay.boletoUrl} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" size="sm">
                    <ExternalLink className="w-4 h-4 mr-1.5" />
                    Visualizar / Imprimir Boleto PDF
                  </Button>
                </a>
              )}
            </CardContent>
          </Card>
        )}

        {pay?.paymentMethod === 'CREDIT_CARD' && (
          <Card>
            <CardContent className="p-5 flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-primary" />
                <span>
                  Cartão {pay.cardBrand || cardBrand} final {pay.cardLastFour || cleanCardDigits.slice(-4)} em{' '}
                  <strong>{pay.installments}x</strong>
                </span>
              </div>
              <Badge>{pay.status}</Badge>
            </CardContent>
          </Card>
        )}

        <div className="flex justify-between">
          <Link href="/store">
            <Button variant="outline" size="sm">
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              Voltar à Vitrine
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/store" className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            Continuar comprando
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-foreground mt-1">
            Checkout Transparente
          </h1>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
          <Lock className="w-4 h-4" />
          Pagar.me V5 Seguro
        </div>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center space-y-3">
            <ShoppingBag className="w-10 h-10 mx-auto text-muted-foreground opacity-40" />
            <p className="text-sm text-muted-foreground">Seu carrinho está vazio.</p>
            <Link href="/store">
              <Button size="sm">Explorar Livros</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <form onSubmit={handleSubmitCheckout} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form Columns */}
          <div className="lg:col-span-7 space-y-6">
            {errorMsg && (
              <div className="p-3.5 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 1. Dados do Cliente */}
            <Card>
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base">1. Dados do Comprador</CardTitle>
              </CardHeader>
              <CardContent className="p-5 pt-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Nome Completo *</Label>
                  <Input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nome completo"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">E-mail *</Label>
                  <Input
                    required
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="email@exemplo.com"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">CPF ou CNPJ *</Label>
                  <Input
                    required
                    value={customerDocument}
                    onChange={(e) => setCustomerDocument(e.target.value)}
                    placeholder="Somente números ou formatado"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Telefone / WhatsApp</Label>
                  <Input
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="(44) 99999-9999"
                  />
                </div>
              </CardContent>
            </Card>

            {/* 2. Endereço e Frete */}
            <Card>
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Truck className="w-4 h-4 text-primary" />
                  2. Entrega & Frete
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 pt-2 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="space-y-1.5">
                    <Label className="text-xs">CEP *</Label>
                    <Input
                      required
                      value={zipCode}
                      onChange={(e) => setZipCode(formatCEP(e.target.value))}
                      placeholder="00000-000"
                      maxLength={9}
                      className="font-mono"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    isLoading={cartLoading}
                    onClick={() => calculateShipping(zipCode)}
                  >
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                    Calcular Frete
                  </Button>
                </div>

                {cartError && <p role="alert" className="text-xs text-destructive">{cartError}</p>}

                {shippingQuotes.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {shippingQuotes.map((quote) => {
                      const active =
                        selectedShipping?.carrier === quote.carrier &&
                        selectedShipping?.service === quote.service;
                      return (
                        <button
                          key={`${quote.carrier}-${quote.service}`}
                          type="button"
                          disabled={!quote.available}
                          onClick={() => selectShipping(quote)}
                          className={`p-3 rounded-xl border text-left text-xs flex items-center justify-between ${
                            active
                              ? 'border-primary bg-primary/10 ring-1 ring-primary'
                              : 'border-border bg-card hover:bg-muted/50'
                          } ${!quote.available ? 'opacity-50' : ''}`}
                        >
                          <div>
                            <div className="font-semibold">{quote.name}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {quote.deliveryDays === 0 ? 'Imediato' : `${quote.deliveryDays} dia(s) úteis`}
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

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-3 space-y-1.5">
                    <Label className="text-xs">Logradouro *</Label>
                    <Input required value={street} onChange={(e) => setStreet(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Número *</Label>
                    <Input required value={number} onChange={(e) => setNumber(e.target.value)} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Complemento</Label>
                    <Input value={complement} onChange={(e) => setComplement(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Bairro *</Label>
                    <Input required value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Cidade *</Label>
                    <Input required value={city} onChange={(e) => setCity(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">UF *</Label>
                    <Input
                      required
                      value={stateUf}
                      onChange={(e) => setStateUf(e.target.value.toUpperCase())}
                      maxLength={2}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 3. Pagamento */}
            <Card>
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base">3. Forma de Pagamento</CardTitle>
              </CardHeader>
              <CardContent className="p-5 pt-2 space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'PIX', label: 'PIX', icon: QrCode },
                      { id: 'CREDIT_CARD', label: 'Cartão', icon: CreditCard },
                      { id: 'BOLETO', label: 'Boleto', icon: FileText },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = paymentMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                          active
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-card text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'PIX' && (
                  <p className="text-xs text-muted-foreground bg-muted/40 p-3 rounded-lg border border-border">
                    Ao finalizar, geraremos o QR Code e o código Copia e Cola com confirmação instantânea.
                  </p>
                )}

                {paymentMethod === 'BOLETO' && (
                  <p className="text-xs text-muted-foreground bg-muted/40 p-3 rounded-lg border border-border">
                    Boleto registrado com vencimento em 3 dias úteis e compensação bancária automática.
                  </p>
                )}

                {paymentMethod === 'CREDIT_CARD' && (
                  <div className="space-y-3 pt-1">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs">Número do Cartão *</Label>
                        {cleanCardDigits.length > 0 && (
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <Badge variant="outline" className="text-[10px]">
                              {cardBrand}
                            </Badge>
                            {cleanCardDigits.length >= 13 && (
                              <span className={cardLuhnOk ? 'text-emerald-600' : 'text-destructive'}>
                                {cardLuhnOk ? 'Luhn OK' : 'Número inválido'}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <Input
                        value={cardNumber}
                        onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                        placeholder="0000 0000 0000 0000"
                        className="font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-1 space-y-1.5">
                        <Label className="text-xs">Validade *</Label>
                        <Input
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                          placeholder="MM/AA"
                          maxLength={5}
                          className="font-mono"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">CVV *</Label>
                        <Input
                          value={cardCvv}
                          onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          placeholder="123"
                          className="font-mono"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Parcelamento</Label>
                        <select
                          value={installments}
                          onChange={(e) => setInstallments(parseInt(e.target.value, 10))}
                          className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-xs"
                        >
                          {Array.from({ length: 12 }, (_, idx) => idx + 1).map((n) => (
                            <option key={n} value={n}>
                              {n}x de {formatCurrencyBRL(totalAmount / n)} sem juros
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Nome Impresso no Cartão *</Label>
                      <Input
                        value={cardHolder}
                        onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                        placeholder="COMO ESTÁ NO CARTÃO"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs">Observações do Pedido (opcional)</Label>
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Instruções de entrega..."
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Summary */}
          <div className="lg:col-span-5">
            <Card className="sticky top-24">
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base">Resumo do Pedido</CardTitle>
              </CardHeader>
              <CardContent className="p-5 pt-2 space-y-4">
                <div className="divide-y divide-border max-h-72 overflow-y-auto">
                  {items.map((item) => (
                    <div key={item.skuId} className="py-2.5 flex justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-foreground line-clamp-1">{item.title}</div>
                        <div className="text-muted-foreground">
                          {item.quantity}x {formatCurrencyBRL(item.unitPrice)} ({item.skuCode})
                        </div>
                      </div>
                      <span className="font-semibold shrink-0">
                        {formatCurrencyBRL(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 pt-3 border-t border-border text-xs">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span>{formatCurrencyBRL(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Frete ({quotedShipping?.name || 'A calcular'})</span>
                    <span>
                      {quotedShipping
                        ? shippingCost === 0
                          ? 'Grátis'
                          : formatCurrencyBRL(shippingCost)
                        : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between text-lg font-bold text-foreground pt-2 border-t border-border">
                    <span>Total</span>
                    <span>{formatCurrencyBRL(totalAmount)}</span>
                  </div>
                </div>

                <Button type="submit" className="w-full" isLoading={isSubmitting}>
                  Confirmar Pedido • {formatCurrencyBRL(totalAmount)}
                </Button>
              </CardContent>
            </Card>
          </div>
        </form>
      )}
    </div>
  );
}
