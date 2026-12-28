'use client';

import React, { useEffect, useState } from 'react';
import { settingsApi } from '@/lib/api/settings';
import type { PagarmeSettings, PaymentMode } from '@/types/settings';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadError } from '@/components/ui/load-error';
import { ListCardsSkeleton } from '@/components/ui/skeleton';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  Copy,
  CreditCard,
  KeyRound,
  QrCode,
  RefreshCw,
  Save,
  X,
} from 'lucide-react';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

const DEFAULT_PAGARME: PagarmeSettings = {
  enabled: true,
  environment: 'sandbox',
  publicKey: '',
  apiKey: '',
  webhookSecret: '',
  statementDescriptor: 'LIVRARIAEDUEM',
  pixEnabled: true,
  pixExpirationMinutes: 30,
  creditCardEnabled: true,
  maxInstallments: 12,
  interestFreeInstallments: 3,
  boletoEnabled: true,
  boletoDueDays: 3,
  boletoInstructions: 'Não receber após o vencimento.',
};

const MODE_NOTICES: Record<PaymentMode, { title: string; text: string; className: string }> = {
  SIMULADO: {
    title: 'Modo simulado: nenhum pagamento é cobrado',
    text: 'A loja está sem chave secreta do Pagar.me. Todo cartão é aprovado e o PIX e o boleto são de mentira. Serve só para testar: cadastre as chaves abaixo antes de vender de verdade.',
    className: 'bg-amber-500/10 border-amber-500/40 text-amber-800 dark:text-amber-300',
  },
  SANDBOX: {
    title: 'Ambiente de teste do Pagar.me',
    text: 'A chave cadastrada é de teste: os pedidos chegam ao Pagar.me, mas nada é cobrado de verdade.',
    className: 'bg-amber-500/10 border-amber-500/40 text-amber-800 dark:text-amber-300',
  },
  PRODUCAO: {
    title: 'Cobrança real ligada',
    text: 'Os pagamentos da loja são cobrados pelo Pagar.me.',
    className: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
  },
  INDISPONIVEL: {
    title: 'A loja não está aceitando pagamento online',
    text: 'O gateway está desativado ou falta a chave secreta. Os clientes não conseguem concluir a compra.',
    className: 'bg-destructive/10 border-destructive/30 text-destructive',
  },
};

export default function PagarmeSettingsPage() {
  const [form, setForm] = useState<PagarmeSettings>(DEFAULT_PAGARME);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [apiKeyPreview, setApiKeyPreview] = useState<string | undefined>();
  const [hasWebhookSecret, setHasWebhookSecret] = useState(false);
  const [mode, setMode] = useState<PaymentMode | undefined>();
  const [modeFailed, setModeFailed] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadMode = async () => {
    try {
      setMode((await settingsApi.getPublicStoreConfig()).paymentOptions?.mode);
      setModeFailed(false);
    } catch {
      setMode(undefined);
      setModeFailed(true);
    }
  };

  const loadConfig = async () => {
    setIsLoading(true);
    try {
      const [tenant] = await Promise.all([settingsApi.getCurrentTenant(), loadMode()]);
      setWebhookUrl(`${API_BASE_URL}/api/v1/webhooks/pagarme/${tenant.id}`);
      const pg = tenant.settings?.pagarme;
      if (pg) {
        setHasApiKey(Boolean(pg.hasApiKey));
        setApiKeyPreview(pg.apiKeyPreview);
        setHasWebhookSecret(Boolean(pg.hasWebhookSecret));
        setForm({
          ...DEFAULT_PAGARME,
          ...pg,
          apiKey: '',
          webhookSecret: '',
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível carregar as configurações do Pagar.me.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    save(false);
  };

  const handleRemoveKey = () => {
    if (
      window.confirm(
        'Remover a chave secreta? A loja deixa de cobrar pelo Pagar.me até outra chave ser cadastrada.'
      )
    ) {
      save(true);
    }
  };

  const save = async (removeApiKey: boolean) => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const updated = await settingsApi.updateCurrentTenant({
        settings: {
          pagarme: {
            ...form,
            ...(removeApiKey ? { apiKey: '', removeApiKey: true } : {}),
            pixExpirationMinutes: Number(form.pixExpirationMinutes) || 30,
            maxInstallments: Math.min(12, Math.max(1, Number(form.maxInstallments) || 12)),
            interestFreeInstallments: Math.min(
              12,
              Math.max(0, Number(form.interestFreeInstallments) || 0)
            ),
            boletoDueDays: Math.max(1, Number(form.boletoDueDays) || 3),
          },
        },
      });
      const savedPg = updated.settings?.pagarme;
      setHasApiKey(Boolean(savedPg?.hasApiKey));
      setApiKeyPreview(savedPg?.apiKeyPreview);
      setHasWebhookSecret(Boolean(savedPg?.hasWebhookSecret));
      setForm((prev) => ({
        ...prev,
        apiKey: '',
        webhookSecret: '',
      }));
      await loadMode();
      setFeedback({
        type: 'success',
        text: 'Configurações do gateway Pagar.me V5 atualizadas com sucesso.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Erro ao salvar configurações do Pagar.me.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  if (isLoading) {
    return <ListCardsSkeleton count={2} variant="form" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <CreditCard className="w-7 h-7 text-primary" />
            Configuração Pagar.me V5
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Chaves de API, ambiente Sandbox/Produção, webhook de confirmação e regras de PIX,
            Cartão e Boleto
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleCopyWebhookUrl}>
            <Copy className="w-4 h-4 mr-1.5" />
            {copiedWebhook ? 'Endpoint do Webhook Copiado' : 'Copiar Endpoint do Webhook'}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={loadConfig}>
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {modeFailed && (
        <LoadError
          message="Não foi possível consultar se a loja está em modo de teste ou cobrando de verdade."
          onRetry={loadMode}
        />
      )}

      {mode && (
        <div role="status" className={`p-4 rounded-lg border text-sm ${MODE_NOTICES[mode].className}`}>
          <p className="font-semibold">{MODE_NOTICES[mode].title}</p>
          <p className="text-xs mt-1">{MODE_NOTICES[mode].text}</p>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-destructive/10 border-destructive/30 text-destructive'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Fechar aviso">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Credenciais & Ambiente */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-primary" />
                  Credenciais & Ambiente da Conta
                </CardTitle>
                <CardDescription className="text-xs">
                  Chaves armazenadas no servidor com mascaramento automático nas consultas do
                  painel.
                </CardDescription>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                />
                Gateway Ativo
              </label>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Ambiente</Label>
              <select
                value={form.environment}
                onChange={(e) =>
                  setForm({ ...form, environment: e.target.value as 'sandbox' | 'production' })
                }
                className="w-full h-9 rounded-md border border-input bg-card px-3 text-xs"
              >
                <option value="sandbox">Sandbox (Testes)</option>
                <option value="production">Produção (Real)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Chave Pública (pk_...)</Label>
              <Input
                value={form.publicKey || ''}
                onChange={(e) => setForm({ ...form, publicKey: e.target.value })}
                placeholder="pk_test_..."
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Chave Secreta (sk_...)</Label>
                {hasApiKey && (
                  <Badge variant="secondary" className="text-[10px]">
                    Configurada {apiKeyPreview || ''}
                  </Badge>
                )}
              </div>
              <Input
                type="password"
                value={form.apiKey || ''}
                onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                placeholder={hasApiKey ? 'Preencha para substituir a chave atual' : 'sk_test_...'}
                className="h-9 text-xs font-mono"
              />
              {hasApiKey && (
                <button
                  type="button"
                  onClick={handleRemoveKey}
                  disabled={isSaving}
                  className="text-xs text-destructive hover:underline"
                >
                  Remover chave
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Senha do Webhook</Label>
                {hasWebhookSecret && (
                  <Badge variant="secondary" className="text-[10px]">
                    Configurado
                  </Badge>
                )}
              </div>
              <Input
                type="password"
                value={form.webhookSecret || ''}
                onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })}
                placeholder={hasWebhookSecret ? 'Preencha para substituir' : 'A mesma senha cadastrada no Pagar.me'}
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Nome na Fatura do Cartão (até 13 letras)</Label>
              <Input
                maxLength={13}
                value={(form.statementDescriptor || '').slice(0, 13)}
                onChange={(e) => setForm({ ...form, statementDescriptor: e.target.value.toUpperCase() })}
                placeholder="LIVRARIAEDUEM"
                className="h-9 text-xs font-mono"
              />
            </div>
          </CardContent>
        </Card>

        {/* Meios de Pagamento */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* PIX */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-emerald-500" />
                  PIX Dinâmico
                </CardTitle>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.pixEnabled}
                    onChange={(e) => setForm({ ...form, pixEnabled: e.target.checked })}
                  />
                  Ativo
                </label>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <Label className="text-xs">Expiração do QR Code (minutos)</Label>
              <Input
                type="number"
                min={5}
                max={1440}
                value={form.pixExpirationMinutes}
                onChange={(e) =>
                  setForm({ ...form, pixExpirationMinutes: parseInt(e.target.value, 10) || 30 })
                }
                className="h-9 text-xs"
              />
            </CardContent>
          </Card>

          {/* Cartão */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-primary" />
                  Cartão de Crédito
                </CardTitle>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.creditCardEnabled}
                    onChange={(e) => setForm({ ...form, creditCardEnabled: e.target.checked })}
                  />
                  Ativo
                </label>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Máx. Parcelas</Label>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={form.maxInstallments}
                  onChange={(e) =>
                    setForm({ ...form, maxInstallments: parseInt(e.target.value, 10) || 12 })
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Sem Juros até</Label>
                <Input
                  type="number"
                  min={0}
                  max={12}
                  value={form.interestFreeInstallments}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      interestFreeInstallments: parseInt(e.target.value, 10) || 0,
                    })
                  }
                  className="h-9 text-xs"
                />
              </div>
            </CardContent>
          </Card>

          {/* Boleto */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <Barcode className="w-4 h-4 text-blue-500" />
                  Boleto Bancário
                </CardTitle>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.boletoEnabled}
                    onChange={(e) => setForm({ ...form, boletoEnabled: e.target.checked })}
                  />
                  Ativo
                </label>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Vencimento padrão (dias corridos)</Label>
                <Input
                  type="number"
                  min={1}
                  max={30}
                  value={form.boletoDueDays}
                  onChange={(e) =>
                    setForm({ ...form, boletoDueDays: parseInt(e.target.value, 10) || 3 })
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Instruções no Boleto</Label>
                <Input
                  value={form.boletoInstructions || ''}
                  onChange={(e) => setForm({ ...form, boletoInstructions: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex justify-end">
          <Button type="submit" isLoading={isSaving}>
            <Save className="w-4 h-4 mr-2" />
            Salvar Configurações do Pagar.me
          </Button>
        </div>
      </form>
    </div>
  );
}
