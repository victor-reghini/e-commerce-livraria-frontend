'use client';

import React, { useEffect, useState } from 'react';
import { DEFAULT_TENANT_ID } from '@/lib/api/tokens';
import { formatCurrencyBRL, formatDate } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

interface PublicBudget {
  storeName: string;
  budgetNumber: string;
  corporateName: string;
  items: Array<{
    title: string;
    skuCode: string;
    quantity: number;
    unitPrice: number;
    discount: number;
    total: number;
  }>;
  subtotal: number;
  discount: number;
  shippingAmount: number;
  totalAmount: number;
  paymentTermsDays: number;
  shippingAddressFormatted?: string | null;
  expiresAt: string;
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

class RequestError extends Error {}

// Sem o apiClient de propósito: a página não usa o login de quem está no navegador nem redireciona para ele
async function post<T>(action: string, body: Record<string, string>): Promise<T> {
  const loja = new URLSearchParams(window.location.search).get('loja') || DEFAULT_TENANT_ID;
  let response: Response;
  try {
    response = await fetch(`${API}/api/v1/store/budgets/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': loja },
      body: JSON.stringify(body),
    });
  } catch {
    throw new RequestError('Não foi possível falar com a loja. Confira a internet e tente de novo.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new RequestError(data?.message || 'Não foi possível concluir. Tente de novo em instantes.');
  }
  return data as T;
}

export function BuyerBudget() {
  const [token, setToken] = useState('');
  const [budget, setBudget] = useState<PublicBudget | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ approved: boolean; message: string } | null>(null);

  useEffect(() => {
    const value = window.location.hash.slice(1);
    setToken(value);
    if (!value) {
      setLoadError('O link está incompleto. Abra o endereço inteiro que a loja enviou.');
      return;
    }
    post<PublicBudget>('view', { token: value })
      .then(setBudget)
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  const answer = async (approved: boolean) => {
    setSending(true);
    setError(null);
    try {
      const result = await post<{ message: string }>(approved ? 'approve' : 'reject', {
        token,
        name: name.trim(),
        reason: approved ? '' : reason.trim(),
      });
      setDone({ approved, message: result.message });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    answer(!rejecting);
  };

  return (
    <main className="min-h-screen bg-muted/30 p-4 sm:p-8">
      <div className="max-w-2xl mx-auto">
        {done ? (
          <Card>
            <CardContent className="p-8 text-center space-y-3" role="status">
              {done.approved ? (
                <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-600" />
              ) : (
                <XCircle className="w-10 h-10 mx-auto text-muted-foreground" />
              )}
              <p className="font-semibold text-foreground">{done.message}</p>
              <p className="text-sm text-muted-foreground">Você já pode fechar esta página.</p>
            </CardContent>
          </Card>
        ) : loadError ? (
          <Card>
            <CardContent className="p-8 text-center space-y-3" role="alert">
              <AlertTriangle className="w-10 h-10 mx-auto text-amber-600" />
              <p className="font-semibold text-foreground">{loadError}</p>
            </CardContent>
          </Card>
        ) : !budget ? (
          <p className="text-center text-sm text-muted-foreground py-16">Carregando orçamento...</p>
        ) : (
          <Card>
            <CardHeader>
              <CardDescription>{budget.storeName}</CardDescription>
              <CardTitle className="text-xl">Orçamento {budget.budgetNumber}</CardTitle>
              <CardDescription>
                Para {budget.corporateName}. Responda até {formatDate(budget.expiresAt)}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 text-sm">
              <ul className="border border-border rounded-lg divide-y divide-border">
                {budget.items.map((it, i) => (
                  <li key={i} className="p-3 flex justify-between gap-3">
                    <div>
                      <div className="font-medium text-foreground">{it.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {it.skuCode} • {it.quantity} × {formatCurrencyBRL(it.unitPrice)}
                        {it.discount > 0 && ` − ${formatCurrencyBRL(it.discount)}`}
                      </div>
                    </div>
                    <strong className="shrink-0">{formatCurrencyBRL(it.total)}</strong>
                  </li>
                ))}
              </ul>

              <dl className="space-y-1">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd>{formatCurrencyBRL(budget.subtotal)}</dd>
                </div>
                {budget.discount > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Desconto</dt>
                    <dd>− {formatCurrencyBRL(budget.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Frete</dt>
                  <dd>{formatCurrencyBRL(budget.shippingAmount)}</dd>
                </div>
                <div className="flex justify-between text-base font-bold pt-1">
                  <dt>Total</dt>
                  <dd>{formatCurrencyBRL(budget.totalAmount)}</dd>
                </div>
              </dl>

              <div className="text-xs text-muted-foreground space-y-1">
                <p>Pagamento por boleto, com prazo de {budget.paymentTermsDays} dias.</p>
                {budget.shippingAddressFormatted && <p>Entrega: {budget.shippingAddressFormatted}</p>}
              </div>

              <form onSubmit={handleSubmit} className="space-y-3 border-t border-border pt-4">
                <div className="space-y-1">
                  <Label htmlFor="buyer-name">Seu nome *</Label>
                  <Input
                    id="buyer-name"
                    required
                    maxLength={255}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                {rejecting && (
                  <div className="space-y-1">
                    <Label htmlFor="buyer-reason">Motivo da recusa (opcional)</Label>
                    <Input
                      id="buyer-reason"
                      maxLength={500}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </div>
                )}
                {error && (
                  <p role="alert" className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs">
                    {error}
                  </p>
                )}
                <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
                  {rejecting ? (
                    <>
                      <Button type="button" variant="outline" onClick={() => setRejecting(false)}>
                        Voltar
                      </Button>
                      <Button type="submit" variant="destructive" isLoading={sending}>
                        Confirmar recusa
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button type="button" variant="outline" onClick={() => setRejecting(true)}>
                        Recusar
                      </Button>
                      <Button type="submit" isLoading={sending}>
                        Aprovar orçamento
                      </Button>
                    </>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
