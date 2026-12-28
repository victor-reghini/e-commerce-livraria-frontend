'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { donationsApi } from '@/lib/api/donations';
import { formatCurrencyBRL, formatDate, formatDocument } from '@/lib/utils/formatters';
import type { DonationRequest, DonationStatus, EmailResult } from '@/types/ecommerce';
import { EmailResultDialog } from '@/components/orders/EmailResultDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { TableCardSkeleton } from '@/components/ui/skeleton';
import { CheckCircle2, Gift, RefreshCw, XCircle } from 'lucide-react';

const STATUS_LABELS: Record<DonationStatus, string> = {
  SOLICITADA: 'Aguardando resposta',
  APROVADA: 'Aprovada',
  RECUSADA: 'Recusada',
};

export default function DonationsPage() {
  const [filter, setFilter] = useState<DonationStatus | ''>('SOLICITADA');
  const [donations, setDonations] = useState<DonationRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answering, setAnswering] = useState<{ donation: DonationRequest; approve: boolean } | null>(null);
  const [storePays, setStorePays] = useState(false);
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [emailResult, setEmailResult] = useState<EmailResult | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setDonations(await donationsApi.list(filter || undefined));
    } catch {
      setError('Não foi possível carregar as solicitações. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const { page, setPage, pageSize, setPageSize, totalItems, totalPages, paginatedItems } = usePagination(donations, 10);

  const open = (donation: DonationRequest, approve: boolean) => {
    setStorePays(false);
    setReason('');
    setDialogError(null);
    setAnswering({ donation, approve });
  };

  const handleAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answering) return;
    setSending(true);
    setDialogError(null);
    try {
      const { donation, approve } = answering;
      const result = approve
        ? await donationsApi.approve(donation.id, storePays)
        : await donationsApi.reject(donation.id, reason.trim());
      setAnswering(null);
      setEmailResult(result.email ?? null);
      load();
    } catch (err) {
      setDialogError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Não foi possível responder a solicitação.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Gift className="w-6 h-6 text-primary" />
            Solicitações de Doação
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Ao aprovar, o pedido é criado e segue o caminho normal em Pedidos. Para oferecer um livro para doação, use o
            Catálogo.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filtrar por situação"
            value={filter}
            onChange={(e) => setFilter(e.target.value as DonationStatus | '')}
            className="h-9 rounded-md border border-input bg-card px-3 text-xs"
          >
            <option value="">Todas</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <Button size="sm" variant="outline" onClick={load}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Atualizar
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs">
          {error}
        </p>
      )}

      {isLoading ? (
        <TableCardSkeleton />
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            {donations.length === 0 ? (
              <p className="p-10 text-center text-xs text-muted-foreground">Nenhuma solicitação por aqui.</p>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="py-3 px-4 font-medium">Livro</th>
                    <th className="py-3 px-4 font-medium">Quem pediu</th>
                    <th className="py-3 px-4 font-medium">Entrega e frete</th>
                    <th className="py-3 px-4 font-medium">Situação</th>
                    <th className="py-3 px-4 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedItems.map((d) => (
                    <tr key={d.id} className="align-top">
                      <td className="py-3 px-4">
                        <div className="font-medium text-foreground">
                          {d.quantity} × {d.productTitle}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono">{d.skuCode}</div>
                        <div className="text-[11px] text-muted-foreground">{formatDate(d.createdAt, true)}</div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-medium text-foreground">{d.customerName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {formatDocument(d.customerDocument)} • {d.customerEmail}
                        </div>
                        {d.message && <p className="text-[11px] mt-1 break-words">&quot;{d.message}&quot;</p>}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        {d.digital ? (
                          'Arquivo digital, sem frete'
                        ) : (
                          <>
                            <div>
                              {d.shippingService}: {formatCurrencyBRL(d.shippingAmount)}
                            </div>
                            <div className="text-[11px] text-muted-foreground">{d.shippingAddressFormatted}</div>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={d.status === 'RECUSADA' ? 'destructive' : d.status === 'APROVADA' ? 'default' : 'secondary'}
                        >
                          {STATUS_LABELS[d.status]}
                        </Badge>
                        {d.decidedAt && (
                          <div className="text-[11px] text-muted-foreground mt-1">
                            {d.decidedBy} em {formatDate(d.decidedAt)}
                          </div>
                        )}
                        {d.rejectionReason && <div className="text-[11px] mt-1">Motivo: {d.rejectionReason}</div>}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {d.status === 'SOLICITADA' && (
                          <div className="inline-flex gap-1.5">
                            <Button size="sm" className="h-7 text-[11px]" onClick={() => open(d, true)}>
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                              Aprovar
                            </Button>
                            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => open(d, false)}>
                              <XCircle className="w-3.5 h-3.5 mr-1" />
                              Recusar
                            </Button>
                          </div>
                        )}
                        {d.orderId && (
                          <Link href="/admin/orders" className="text-primary hover:underline">
                            Ver em Pedidos
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[10, 20, 50]}
          />
        </Card>
      )}

      {answering && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleAnswer}
            role="dialog"
            aria-label={answering.approve ? 'Aprovar doação' : 'Recusar doação'}
            className="bg-card border border-border w-full max-w-md rounded-2xl shadow-2xl p-5 space-y-4 text-sm"
          >
            <h2 className="font-semibold text-foreground">
              {answering.approve ? 'Aprovar' : 'Recusar'} doação de {answering.donation.quantity} ×{' '}
              {answering.donation.productTitle}
            </h2>
            {!answering.approve ? (
              <div className="space-y-1.5">
                <Label htmlFor="reject-reason" className="text-xs">
                  Motivo (o cliente vai ver) *
                </Label>
                <Input
                  id="reject-reason"
                  required
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            ) : answering.donation.digital ? (
              <p className="text-xs text-muted-foreground">
                O arquivo fica liberado na conta de {answering.donation.customerName}.
              </p>
            ) : answering.donation.shippingAmount === 0 ? (
              <p className="text-xs text-muted-foreground">Não há frete a pagar: o pedido já fica pronto para envio ou retirada.</p>
            ) : (
              <fieldset className="space-y-2 text-xs">
                <legend className="font-medium mb-1">Quem paga o frete?</legend>
                <label className="flex items-start gap-2">
                  <input type="radio" name="freight" checked={!storePays} onChange={() => setStorePays(false)} />
                  <span>
                    O cliente: gera um boleto de {formatCurrencyBRL(answering.donation.shippingAmount)} e o envio espera o
                    pagamento
                  </span>
                </label>
                <label className="flex items-start gap-2">
                  <input type="radio" name="freight" checked={storePays} onChange={() => setStorePays(true)} />
                  <span>A loja: o pedido já fica pronto para envio</span>
                </label>
              </fieldset>
            )}
            {dialogError && (
              <p role="alert" className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs">
                {dialogError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setAnswering(null)}>
                Cancelar
              </Button>
              <Button type="submit" size="sm" variant={answering.approve ? 'default' : 'destructive'} isLoading={sending}>
                {answering.approve ? 'Aprovar e criar pedido' : 'Recusar solicitação'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {emailResult && <EmailResultDialog result={emailResult} onClose={() => setEmailResult(null)} />}
    </div>
  );
}
