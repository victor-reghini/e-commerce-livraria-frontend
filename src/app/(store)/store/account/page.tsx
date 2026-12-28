'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/lib/stores/authStore';
import { ecommerceApi } from '@/lib/api/ecommerce';
import { catalogApi } from '@/lib/api/catalog';
import { formatCurrencyBRL, formatDate } from '@/lib/utils/formatters';
import { distributionLabel } from '@/lib/utils/catalogHelpers';
import type { Product } from '@/types/catalog';
import { donationsApi } from '@/lib/api/donations';
import type { DonationRequest, Order } from '@/types/ecommerce';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { LoadError } from '@/components/ui/load-error';
import { ListCardsSkeleton } from '@/components/ui/skeleton';
import { apiErrorStatus } from '@/lib/utils/apiError';
import { trackLoadFailures } from '@/lib/utils/loadFailures';
import {
  BookOpen,
  Download,
  ExternalLink,
  LogIn,
  Package,
  RefreshCw,
  Search,
  Truck,
} from 'lucide-react';

type AccountTab = 'orders' | 'ebooks';

export default function CustomerAccountPage() {
  const { isAuthenticated, user } = useAuthStore();

  const [tab, setTab] = useState<AccountTab>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [catalogEbooks, setCatalogEbooks] = useState<Product[]>([]);
  const [donations, setDonations] = useState<DonationRequest[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [failed, setFailed] = useState({ orders: false, ebooks: false });

  const loadAccountData = async () => {
    setIsLoading(true);
    setAuthRequired(false);
    const { orElse, message } = trackLoadFailures();
    try {
      const [ordersRes, productsRes, donationsRes] = await Promise.all([
        orElse(
          'seus pedidos',
          ecommerceApi.listMyOrders(0, 50).catch((err: unknown) => {
            const status = apiErrorStatus(err);
            if (status !== 401 && status !== 403) throw err;
            setAuthRequired(true);
            return [] as Order[];
          }),
          null
        ),
        orElse('os e-books', ecommerceApi.listStoreProducts({ size: 200 }), null),
        isAuthenticated
          ? orElse('suas solicitações de doação', donationsApi.listMine(), [] as DonationRequest[])
          : ([] as DonationRequest[]),
      ]);
      setLoadError(message());
      setFailed({ orders: !ordersRes, ebooks: !productsRes });
      setDonations(donationsRes);

      setOrders(Array.isArray(ordersRes) ? ordersRes : []);
      const ebooksOnly = (Array.isArray(productsRes) ? productsRes : []).filter((p) =>
        (p.skus || []).some((s) => Boolean(s.ebookMetadata || s.isEbook))
      );
      setCatalogEbooks(ebooksOnly);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAccountData();
  }, []);

  const ebookBySkuId = useMemo(() => {
    const map = new Map<string, { product: Product; skuId: string }>();
    for (const p of catalogEbooks) {
      for (const s of p.skus || []) {
        if (s.ebookMetadata || s.isEbook) {
          map.set(s.id, { product: p, skuId: s.id });
        }
      }
    }
    return map;
  }, [catalogEbooks]);

  const purchasedEbookSkuIds = useMemo(() => {
    const set = new Set<string>();
    for (const ord of orders) {
      if (ord.status === 'CANCELADO') continue;
      for (const it of ord.items || []) {
        if (ebookBySkuId.has(it.skuId)) {
          set.add(it.skuId);
        }
      }
    }
    return set;
  }, [orders, ebookBySkuId]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerDocument.includes(q)
    );
  }, [orders, searchQuery]);

  const {
    page: accountOrdersPage,
    setPage: setAccountOrdersPage,
    pageSize: accountOrdersPageSize,
    setPageSize: setAccountOrdersPageSize,
    totalItems: accountOrdersTotalItems,
    totalPages: accountOrdersTotalPages,
    paginatedItems: paginatedAccountOrders,
  } = usePagination(filteredOrders, 10);

  const {
    page: ebooksPage,
    setPage: setEbooksPage,
    pageSize: ebooksPageSize,
    setPageSize: setEbooksPageSize,
    totalItems: ebooksTotalItems,
    totalPages: ebooksTotalPages,
    paginatedItems: paginatedEbooks,
  } = usePagination(catalogEbooks, 12);

  const handleDownloadEbook = async (skuId: string) => {
    try {
      const url = await catalogApi.getEbookDownloadUrl(skuId);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      alert('Não foi possível gerar a URL pré-assinada de download deste e-book.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Área do Cliente & E-books
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            {isAuthenticated
              ? `Conectado como ${user?.name || user?.email}`
              : 'Acompanhe seus pedidos e acesse downloads digitais via URL pré-assinada.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={tab === 'orders' ? 'default' : 'outline'}
            onClick={() => setTab('orders')}
          >
            <Package className="w-4 h-4 mr-1.5" />
            Meus Pedidos{failed.orders ? '' : ` (${orders.length})`}
          </Button>
          <Button
            size="sm"
            variant={tab === 'ebooks' ? 'default' : 'outline'}
            onClick={() => setTab('ebooks')}
          >
            <BookOpen className="w-4 h-4 mr-1.5" />
            Biblioteca E-books{failed.ebooks ? '' : ` (${catalogEbooks.length})`}
          </Button>
        </div>
      </div>

      <LoadError message={loadError} onRetry={loadAccountData} />

      {tab === 'orders' && (
        <div className="space-y-4">
          {authRequired || !isAuthenticated ? (
            <Card>
              <CardContent className="p-8 text-center space-y-3">
                <LogIn className="w-10 h-10 mx-auto text-primary opacity-70" />
                <h2 className="font-semibold text-base text-foreground">
                  Faça login para visualizar seus pedidos
                </h2>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Por segurança e proteção LGPD, a consulta ao histórico completo de pedidos e boletos requer autenticação.
                </p>
                <Link href="/login">
                  <Button size="sm">Entrar na Minha Conta</Button>
                </Link>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex gap-2">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por nº do pedido, cliente ou CPF/CNPJ..."
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <Button size="sm" variant="outline" onClick={loadAccountData}>
                  <RefreshCw className="w-4 h-4 mr-1.5" />
                  Atualizar
                </Button>
              </div>

              {donations.length > 0 && (
                <Card>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm">Minhas solicitações de doação</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-0 divide-y divide-border text-xs">
                    {donations.map((d) => {
                      const order = orders.find((o) => o.id === d.orderId);
                      return (
                        <div key={d.id} className="py-2 flex items-start justify-between gap-3">
                          <div>
                            <div className="font-medium text-foreground">
                              {d.quantity} × {d.productTitle}
                            </div>
                            <div className="text-muted-foreground">
                              {formatDate(d.createdAt)}
                              {order && ` • Pedido #${order.orderNumber}`}
                              {order?.status === 'AGUARDANDO_PAGAMENTO' && ' • Pague o frete para liberar o envio'}
                              {d.rejectionReason && ` • Motivo: ${d.rejectionReason}`}
                            </div>
                          </div>
                          <Badge variant={d.status === 'RECUSADA' ? 'destructive' : 'secondary'}>
                            {d.status === 'SOLICITADA' ? 'Em análise' : d.status === 'APROVADA' ? 'Aprovada' : 'Recusada'}
                          </Badge>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              )}

              {isLoading ? (
                <ListCardsSkeleton count={3} variant="order" />
              ) : filteredOrders.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center text-xs text-muted-foreground">
                    {failed.orders ? 'Seus pedidos não foram carregados.' : 'Nenhum pedido encontrado.'}
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {paginatedAccountOrders.map((order) => (
                    <Card key={order.id}>
                      <CardHeader className="p-4 pb-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <CardTitle className="text-sm font-mono">
                              Pedido #{order.orderNumber}
                            </CardTitle>
                            <CardDescription className="text-xs">
                              {formatDate(order.createdAt, true)} • {order.customerName}
                            </CardDescription>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={order.status === 'CANCELADO' ? 'destructive' : 'secondary'}>
                              {order.status}
                            </Badge>
                            <span className="font-bold text-sm text-foreground">
                              {formatCurrencyBRL(order.totalAmount)}
                            </span>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-2 space-y-2 text-xs">
                        <div className="divide-y divide-border border-t border-border">
                          {(order.items || []).map((item) => (
                            <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                              <div>
                                <span className="font-medium text-foreground">{item.productTitle}</span>
                                <span className="text-muted-foreground ml-2 font-mono">
                                  ({item.skuCode}) × {item.quantity}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {ebookBySkuId.has(item.skuId) && order.status !== 'CANCELADO' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px]"
                                    onClick={() => handleDownloadEbook(item.skuId)}
                                  >
                                    <Download className="w-3 h-3 mr-1 text-purple-500" />
                                    Baixar E-book
                                  </Button>
                                )}
                                <span className="font-semibold">{formatCurrencyBRL(item.total)}</span>
                              </div>
                            </div>
                          ))}
                        </div>

                        {(order.trackingCode || order.shippingAddressFormatted || order.payments?.[0]?.boletoUrl) && (
                          <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Truck className="w-3.5 h-3.5" />
                              {order.shippingAddressFormatted || 'Retirada / Digital'}
                              {order.trackingCode ? ` • Rastreio: ${order.trackingCode}` : ''}
                            </span>
                            {order.payments?.[0]?.boletoUrl && (
                              <a
                                href={order.payments[0].boletoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                Abrir Boleto
                              </a>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}

                  <div className="rounded-xl border border-border bg-card overflow-hidden">
                    <Pagination
                      page={accountOrdersPage}
                      totalPages={accountOrdersTotalPages}
                      totalItems={accountOrdersTotalItems}
                      pageSize={accountOrdersPageSize}
                      onPageChange={setAccountOrdersPage}
                      onPageSizeChange={setAccountOrdersPageSize}
                      pageSizeOptions={[10, 20, 50]}
                      className="border-t-0"
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'ebooks' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedEbooks.map((book) => {
            const sku = book.skus.find((s) => Boolean(s.ebookMetadata || s.isEbook));
            if (!sku) return null;
            const isPurchased = purchasedEbookSkuIds.has(sku.id);
            const cover = book.coverUrl || sku.coverUrl;
            const sizeBytes = sku.ebookMetadata?.fileSizeBytes || 0;
            const sizeLabel =
              sizeBytes > 1024 * 1024
                ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;

            return (
              <Card key={book.id} className="flex flex-col">
                <CardContent className="p-4 flex gap-3 flex-1">
                  <div className="w-16 h-24 rounded border border-border bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover} alt={book.title} className="w-full h-full object-cover" />
                    ) : (
                      <BookOpen className="w-6 h-6 text-muted-foreground opacity-40" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        <Badge variant="secondary" className="text-[10px]">
                          {sku.ebookMetadata?.fileFormat || 'PDF'} • {sizeLabel}
                        </Badge>
                        {isPurchased && (
                          <Badge className="text-[10px] bg-emerald-600">Adquirido</Badge>
                        )}
                      </div>
                      <Link
                        href={`/store/products/${book.slug}`}
                        className="text-xs font-semibold text-foreground line-clamp-2 hover:text-primary"
                      >
                        {book.title}
                      </Link>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-primary">
                        {distributionLabel(sku) || (sku.price > 0 ? formatCurrencyBRL(sku.promotionalPrice ?? sku.price) : 'Gratuito')}
                      </span>
                      <Button
                        size="sm"
                        variant={isPurchased || sku.price === 0 ? 'default' : 'outline'}
                        className="h-7 text-xs"
                        onClick={() => handleDownloadEbook(sku.id)}
                      >
                        <Download className="w-3.5 h-3.5 mr-1" />
                        Download
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          </div>

          {catalogEbooks.length > 0 && (
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <Pagination
                page={ebooksPage}
                totalPages={ebooksTotalPages}
                totalItems={ebooksTotalItems}
                pageSize={ebooksPageSize}
                onPageChange={setEbooksPage}
                onPageSizeChange={setEbooksPageSize}
                pageSizeOptions={[12, 24, 48]}
                className="border-t-0"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
