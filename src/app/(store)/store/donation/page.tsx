'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ecommerceApi } from '@/lib/api/ecommerce';
import { donationsApi } from '@/lib/api/donations';
import { useAuthStore } from '@/lib/stores/authStore';
import { formatCEP, formatCurrencyBRL } from '@/lib/utils/formatters';
import type { Product, Sku } from '@/types/catalog';
import type { DonationRequest, ShippingQuote } from '@/types/ecommerce';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isNotFound } from '@/lib/utils/apiError';
import { ArrowLeft, CheckCircle2, LogIn } from 'lucide-react';

const errorText = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const FIELDS = [
  { key: 'street', label: 'Logradouro *', className: 'sm:col-span-3' },
  { key: 'number', label: 'Número *', className: '' },
  { key: 'complement', label: 'Complemento', className: 'sm:col-span-2' },
  { key: 'neighborhood', label: 'Bairro *', className: 'sm:col-span-2' },
  { key: 'city', label: 'Cidade *', className: 'sm:col-span-3' },
  { key: 'state', label: 'UF *', className: '' },
] as const;

function DonationForm() {
  const params = useSearchParams();
  const slug = params.get('livro') || '';
  const skuId = params.get('sku') || '';
  const { isAuthenticated, user } = useAuthStore();

  const [mounted, setMounted] = useState(false);
  const [product, setProduct] = useState<Product | null>(null);
  const [sku, setSku] = useState<Sku | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [person, setPerson] = useState({ name: user?.name || '', document: '', phone: '', message: '' });
  const [quantity, setQuantity] = useState(1);
  const [zip, setZip] = useState('');
  const [address, setAddress] = useState({
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: '',
  });
  const [quotes, setQuotes] = useState<ShippingQuote[]>([]);
  const [chosen, setChosen] = useState<ShippingQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<DonationRequest | null>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    setLoaded(false);
    setLoadFailed(false);
    ecommerceApi
      .getStoreProductBySlug(slug)
      .then((p) => {
        setProduct(p);
        setSku(p.skus.find((s) => s.id === skuId && s.distribution === 'DOACAO' && s.active !== false) ?? null);
      })
      .catch((err) => {
        setProduct(null);
        setLoadFailed(!isNotFound(err));
      })
      .finally(() => setLoaded(true));
  }, [slug, skuId, loadAttempt]);

  const cleanZip = zip.replace(/\D/g, '');
  const digital = sku?.bindingType === 'DIGITAL_EBOOK';

  // Frete de novo a cada mudança de CEP ou quantidade
  useEffect(() => {
    setQuotes([]);
    setChosen(null);
    if (!sku || digital || cleanZip.length !== 8 || !isAuthenticated) return;
    let active = true;
    setQuoting(true);
    setError(null);
    donationsApi
      .quote(sku.id, quantity, cleanZip)
      .then((list) => active && setQuotes(list.filter((q) => q.available)))
      .catch((err) => active && setError(errorText(err, 'Não foi possível calcular o frete.')))
      .finally(() => active && setQuoting(false));
    return () => {
      active = false;
    };
  }, [sku, digital, cleanZip, quantity, isAuthenticated]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sku) return;
    if (!digital && !chosen) {
      setError('Informe o CEP e escolha a forma de envio.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      setCreated(
        await donationsApi.create({
          skuId: sku.id,
          quantity,
          customerName: person.name.trim(),
          customerDocument: person.document.replace(/\D/g, ''),
          customerPhone: person.phone.trim() || undefined,
          message: person.message.trim() || undefined,
          ...(digital
            ? {}
            : {
                shippingAddress: { ...address, zipCode: cleanZip },
                shippingCarrier: chosen!.carrier,
                shippingService: chosen!.service,
              }),
        })
      );
    } catch (err) {
      setError(errorText(err, 'Não foi possível enviar a solicitação.'));
    } finally {
      setSending(false);
    }
  };

  if (!loaded || !mounted) return <p className="py-16 text-center text-sm text-muted-foreground">Carregando...</p>;

  if (!product || !sku) {
    return (
      <div className="py-16 text-center space-y-4">
        <p className="text-sm font-medium text-foreground">
          {loadFailed ? 'Não foi possível carregar este livro agora.' : 'Este livro não está disponível para doação.'}
        </p>
        {loadFailed && (
          <Button size="sm" className="mr-2" onClick={() => setLoadAttempt((n) => n + 1)}>
            Tentar novamente
          </Button>
        )}
        <Link href="/store">
          <Button variant="outline" size="sm">
            Voltar para a Loja
          </Button>
        </Link>
      </div>
    );
  }

  if (created) {
    return (
      <Card className="max-w-2xl mx-auto">
        <CardContent className="p-8 text-center space-y-3" role="status">
          <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-600" />
          <p className="font-semibold text-foreground">Solicitação enviada!</p>
          <p className="text-sm text-muted-foreground">
            A loja vai analisar o seu pedido de &quot;{created.productTitle}&quot;.
            {created.shippingAmount > 0 &&
              ` Se for aprovado, você recebe um boleto de ${formatCurrencyBRL(created.shippingAmount)}, só do frete.`}{' '}
            Acompanhe em Minha Conta.
          </p>
          <Link href="/store/account">
            <Button size="sm">Ver minhas solicitações</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <Link
        href={`/store/products/${product.slug}`}
        className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Voltar ao livro
      </Link>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Solicitar doação: {product.title}</CardTitle>
          <CardDescription className="text-xs">
            O livro é gratuito e a loja precisa aprovar a solicitação.
            {digital ? ' Depois da aprovação, o arquivo fica liberado na sua conta.' : ' O frete normalmente é pago por quem recebe.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!isAuthenticated ? (
            <div className="py-6 text-center space-y-3">
              <LogIn className="w-8 h-8 mx-auto text-primary opacity-70" />
              <p className="text-sm text-foreground">Entre na sua conta para solicitar a doação.</p>
              <Link href="/login">
                <Button size="sm">Entrar na Minha Conta</Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs" htmlFor="donation-name">Nome completo ou instituição *</Label>
                  <Input
                    id="donation-name"
                    required
                    value={person.name}
                    onChange={(e) => setPerson({ ...person, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs" htmlFor="donation-document">CPF ou CNPJ *</Label>
                  <Input
                    id="donation-document"
                    required
                    value={person.document}
                    onChange={(e) => setPerson({ ...person, document: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs" htmlFor="donation-phone">Telefone</Label>
                  <Input
                    id="donation-phone"
                    maxLength={30}
                    value={person.phone}
                    onChange={(e) => setPerson({ ...person, phone: e.target.value })}
                  />
                </div>
                {!digital && (
                  <div className="space-y-1.5">
                    <Label className="text-xs" htmlFor="donation-quantity">Quantidade *</Label>
                    <Input
                      id="donation-quantity"
                      type="number"
                      required
                      min={1}
                      max={100}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
                    />
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="donation-message">Para que vai usar o livro?</Label>
                <Input
                  id="donation-message"
                  maxLength={1000}
                  value={person.message}
                  onChange={(e) => setPerson({ ...person, message: e.target.value })}
                />
              </div>

              {!digital && (
                <>
                  <div className="space-y-1.5 max-w-[12rem]">
                    <Label className="text-xs" htmlFor="donation-zip">CEP *</Label>
                    <Input
                      id="donation-zip"
                      required
                      maxLength={9}
                      placeholder="00000-000"
                      value={zip}
                      onChange={(e) => setZip(formatCEP(e.target.value))}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    {FIELDS.map((f) => (
                      <div key={f.key} className={`space-y-1.5 ${f.className}`}>
                        <Label className="text-xs" htmlFor={`donation-${f.key}`}>{f.label}</Label>
                        <Input
                          id={`donation-${f.key}`}
                          required={f.key !== 'complement'}
                          minLength={f.key === 'state' ? 2 : undefined}
                          maxLength={f.key === 'state' ? 2 : 255}
                          value={address[f.key]}
                          onChange={(e) =>
                            setAddress({
                              ...address,
                              [f.key]: f.key === 'state' ? e.target.value.toUpperCase() : e.target.value,
                            })
                          }
                        />
                      </div>
                    ))}
                  </div>
                  <fieldset className="space-y-2">
                    <legend className="text-xs font-medium">Forma de envio *</legend>
                    {quoting && <p className="text-xs text-muted-foreground">Calculando o frete...</p>}
                    {!quoting && quotes.length === 0 && (
                      <p className="text-xs text-muted-foreground">Informe o CEP para ver as opções.</p>
                    )}
                    {quotes.map((q) => (
                      <label
                        key={`${q.carrier}-${q.service}`}
                        className="flex items-center gap-2 p-2.5 rounded-lg border border-border text-xs cursor-pointer"
                      >
                        <input type="radio" name="frete" checked={chosen === q} onChange={() => setChosen(q)} />
                        <span className="flex-1">
                          {q.name}
                          {q.deliveryDays > 0 && ` (${q.deliveryDays} dia(s) úteis)`}
                        </span>
                        <strong>{q.price === 0 ? 'Grátis' : formatCurrencyBRL(q.price)}</strong>
                      </label>
                    ))}
                  </fieldset>
                </>
              )}

              {error && (
                <p role="alert" className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full" isLoading={sending}>
                Enviar solicitação
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function DonationPage() {
  return (
    <Suspense fallback={null}>
      <DonationForm />
    </Suspense>
  );
}
