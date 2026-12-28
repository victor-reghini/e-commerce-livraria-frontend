'use client';

import React, { useEffect, useState } from 'react';
import { settingsApi } from '@/lib/api/settings';
import { ecommerceApi } from '@/lib/api/ecommerce';
import { formatCEP, formatCurrencyBRL } from '@/lib/utils/formatters';
import type { ShippingSettings } from '@/types/settings';
import type { ShippingQuote } from '@/types/ecommerce';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadError } from '@/components/ui/load-error';
import { ListCardsSkeleton } from '@/components/ui/skeleton';
import { apiErrorMessage } from '@/lib/utils/apiError';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Package,
  RefreshCw,
  Save,
  Store,
  Truck,
  X,
} from 'lucide-react';

const DEFAULT_SHIPPING: ShippingSettings = {
  originZip: '87020-900',
  correiosEnabled: true,
  correiosEnvironment: 'homologation',
  correiosUsername: '',
  correiosAccessCode: '',
  correiosContract: '',
  correiosPostageCard: '',
  correiosSedexEnabled: true,
  correiosPacEnabled: true,
  correiosImpressoEnabled: true,
  melhorEnvioEnabled: true,
  melhorEnvioToken: '',
  pickupEnabled: true,
  pickupInstructions: 'Retirada no Balcão da Livraria',
  freeShippingThreshold: 150,
  extraDays: 0,
  handlingFee: 0,
  defaultWeightGrams: 350,
  defaultHeightCm: 3,
  defaultWidthCm: 16,
  defaultLengthCm: 23,
};

export default function ShippingSettingsPage() {
  const [form, setForm] = useState<ShippingSettings>(DEFAULT_SHIPPING);
  const [hasCorreiosCode, setHasCorreiosCode] = useState(false);
  const [hasMeToken, setHasMeToken] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Live quote simulator
  const [simZip, setSimZip] = useState('01310-100');
  const [simQuotes, setSimQuotes] = useState<ShippingQuote[]>([]);
  const [simulating, setSimulating] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  const loadConfig = async () => {
    setIsLoading(true);
    try {
      const tenant = await settingsApi.getCurrentTenant();
      const s = tenant.settings?.shipping;
      if (s) {
        setHasCorreiosCode(Boolean(s.hasCorreiosAccessCode));
        setHasMeToken(Boolean(s.hasMelhorEnvioToken));
        setForm({
          ...DEFAULT_SHIPPING,
          ...s,
          originZip: formatCEP(s.originZip || DEFAULT_SHIPPING.originZip),
          correiosAccessCode: '',
          melhorEnvioToken: '',
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível carregar as configurações de frete da livraria.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      const updated = await settingsApi.updateCurrentTenant({
        settings: {
          freeShippingThreshold: Number(form.freeShippingThreshold) || 0,
          shipping: {
            ...form,
            originZip: form.originZip.replace(/\D/g, ''),
            freeShippingThreshold: Number(form.freeShippingThreshold) || 0,
            extraDays: Number(form.extraDays) || 0,
            handlingFee: Number(form.handlingFee) || 0,
            defaultWeightGrams: Number(form.defaultWeightGrams) || 300,
            defaultHeightCm: Number(form.defaultHeightCm) || 3,
            defaultWidthCm: Number(form.defaultWidthCm) || 16,
            defaultLengthCm: Number(form.defaultLengthCm) || 23,
          },
        },
      });
      const savedShip = updated.settings?.shipping;
      setHasCorreiosCode(Boolean(savedShip?.hasCorreiosAccessCode));
      setHasMeToken(Boolean(savedShip?.hasMelhorEnvioToken));
      setForm((prev) => ({
        ...prev,
        correiosAccessCode: '',
        melhorEnvioToken: '',
      }));
      setFeedback({
        type: 'success',
        text: 'Configurações de frete e integração com os Correios salvas no servidor.',
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'Erro ao salvar configurações de frete.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimulating(true);
    setSimError(null);
    try {
      const quotes = await ecommerceApi.calculateShipping({
        destinationZip: simZip.replace(/\D/g, ''),
        sessionId: 'admin-shipping-simulator',
      });
      setSimQuotes(Array.isArray(quotes) ? quotes : []);
      if (!Array.isArray(quotes) || quotes.length === 0) {
        setSimError('Nenhuma forma de envio atende este CEP com as regras salvas.');
      }
    } catch (err) {
      setSimQuotes([]);
      setSimError(apiErrorMessage(err, 'Não foi possível consultar o frete. Tente novamente.'));
    } finally {
      setSimulating(false);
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
            <Truck className="w-7 h-7 text-primary" />
            Configuração de Frete & Correios
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Credenciais Correios CWS/SIGEP, Melhor Envio, CEP de origem, frete grátis e retirada
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadConfig}>
          <RefreshCw className="w-4 h-4 mr-1.5" />
          Recarregar
        </Button>
      </div>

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
        {/* Origem & Regras Gerais */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Package className="w-4 h-4 text-primary" />
              Origem, Frete Grátis & Dimensões Padrão
            </CardTitle>
            <CardDescription className="text-xs">
              Parâmetros usados pelo motor de cotação cúbica (fator 6000) quando algum livro não
              possuir medidas específicas.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="origin-zip" className="text-xs">
                CEP de Origem *
              </Label>
              <Input
                id="origin-zip"
                value={form.originZip}
                maxLength={9}
                onChange={(e) => setForm({ ...form, originZip: formatCEP(e.target.value) })}
                placeholder="00000-000"
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="free-threshold" className="text-xs">
                Frete Grátis a partir de (R$)
              </Label>
              <Input
                id="free-threshold"
                type="number"
                step="0.01"
                min={0}
                value={form.freeShippingThreshold}
                onChange={(e) =>
                  setForm({ ...form, freeShippingThreshold: parseFloat(e.target.value) || 0 })
                }
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="extra-days" className="text-xs">
                Dias Extras (Expedição)
              </Label>
              <Input
                id="extra-days"
                type="number"
                min={0}
                value={form.extraDays}
                onChange={(e) =>
                  setForm({ ...form, extraDays: parseInt(e.target.value, 10) || 0 })
                }
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="handling-fee" className="text-xs">
                Taxa de Embalagem (R$)
              </Label>
              <Input
                id="handling-fee"
                type="number"
                step="0.01"
                min={0}
                value={form.handlingFee}
                onChange={(e) =>
                  setForm({ ...form, handlingFee: parseFloat(e.target.value) || 0 })
                }
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Peso Padrão (g)</Label>
              <Input
                type="number"
                min={50}
                value={form.defaultWeightGrams}
                onChange={(e) =>
                  setForm({ ...form, defaultWeightGrams: parseInt(e.target.value, 10) || 300 })
                }
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Altura Padrão (cm)</Label>
              <Input
                type="number"
                min={1}
                value={form.defaultHeightCm}
                onChange={(e) =>
                  setForm({ ...form, defaultHeightCm: parseInt(e.target.value, 10) || 3 })
                }
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Largura Padrão (cm)</Label>
              <Input
                type="number"
                min={1}
                value={form.defaultWidthCm}
                onChange={(e) =>
                  setForm({ ...form, defaultWidthCm: parseInt(e.target.value, 10) || 16 })
                }
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Comprimento Padrão (cm)</Label>
              <Input
                type="number"
                min={1}
                value={form.defaultLengthCm}
                onChange={(e) =>
                  setForm({ ...form, defaultLengthCm: parseInt(e.target.value, 10) || 23 })
                }
                className="h-9 text-xs"
              />
            </div>
          </CardContent>
        </Card>

        {/* Integração Correios */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Integração Oficial Correios (CWS / Contrato)</CardTitle>
                <CardDescription className="text-xs">
                  Credenciais do portal Meu Correios e serviços disponíveis para livros.
                </CardDescription>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.correiosEnabled}
                  onChange={(e) => setForm({ ...form, correiosEnabled: e.target.checked })}
                />
                Habilitar Correios
              </label>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Ambiente</Label>
                <select
                  value={form.correiosEnvironment}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      correiosEnvironment: e.target.value as 'homologation' | 'production',
                    })
                  }
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-xs"
                >
                  <option value="homologation">Homologação (Sandbox)</option>
                  <option value="production">Produção</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Usuário Meu Correios</Label>
                <Input
                  value={form.correiosUsername || ''}
                  onChange={(e) => setForm({ ...form, correiosUsername: e.target.value })}
                  placeholder="CNPJ ou usuário CWS"
                  className="h-9 text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Código de Acesso / Senha API</Label>
                  {hasCorreiosCode && (
                    <Badge variant="secondary" className="text-[10px]">
                      Configurado
                    </Badge>
                  )}
                </div>
                <Input
                  type="password"
                  value={form.correiosAccessCode || ''}
                  onChange={(e) => setForm({ ...form, correiosAccessCode: e.target.value })}
                  placeholder={hasCorreiosCode ? 'Preencha para substituir' : 'Código de acesso CWS'}
                  className="h-9 text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Número do Contrato</Label>
                <Input
                  value={form.correiosContract || ''}
                  onChange={(e) => setForm({ ...form, correiosContract: e.target.value })}
                  placeholder="9912345678"
                  className="h-9 text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Cartão de Postagem</Label>
                <Input
                  value={form.correiosPostageCard || ''}
                  onChange={(e) => setForm({ ...form, correiosPostageCard: e.target.value })}
                  placeholder="0071234567"
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-border flex flex-wrap gap-5 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.correiosSedexEnabled}
                  onChange={(e) => setForm({ ...form, correiosSedexEnabled: e.target.checked })}
                />
                SEDEX (Expresso)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.correiosPacEnabled}
                  onChange={(e) => setForm({ ...form, correiosPacEnabled: e.target.checked })}
                />
                PAC (Econômico)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.correiosImpressoEnabled}
                  onChange={(e) => setForm({ ...form, correiosImpressoEnabled: e.target.checked })}
                />
                Impresso Módico / Registro Módico (Tarifa reduzida para livros)
              </label>
            </div>
          </CardContent>
        </Card>

        {/* Melhor Envio & Retirada */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Melhor Envio</CardTitle>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.melhorEnvioEnabled}
                    onChange={(e) => setForm({ ...form, melhorEnvioEnabled: e.target.checked })}
                  />
                  Habilitar
                </label>
              </div>
              <CardDescription className="text-xs">
                Cotações Jadlog, Azul Cargo e Loggi integradas no checkout.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Token Bearer Melhor Envio</Label>
                {hasMeToken && (
                  <Badge variant="secondary" className="text-[10px]">
                    Configurado
                  </Badge>
                )}
              </div>
              <Input
                type="password"
                value={form.melhorEnvioToken || ''}
                onChange={(e) => setForm({ ...form, melhorEnvioToken: e.target.value })}
                placeholder={hasMeToken ? 'Preencha para substituir' : 'Token OAuth Melhor Envio'}
                className="h-9 text-xs font-mono"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <Store className="w-4 h-4 text-primary" />
                  Retirada Presencial no Balcão
                </CardTitle>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.pickupEnabled}
                    onChange={(e) => setForm({ ...form, pickupEnabled: e.target.checked })}
                  />
                  Habilitar
                </label>
              </div>
              <CardDescription className="text-xs">
                Opção gratuita de retirada direta na sede da livraria.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-1.5">
              <Label className="text-xs">Rótulo / Instruções exibidas ao cliente</Label>
              <Input
                value={form.pickupInstructions || ''}
                onChange={(e) => setForm({ ...form, pickupInstructions: e.target.value })}
                placeholder="Retirada no Balcão da Livraria"
                className="h-9 text-xs"
              />
            </CardContent>
          </Card>
        </div>

        <div className="flex justify-end">
          <Button type="submit" isLoading={isSaving}>
            <Save className="w-4 h-4 mr-2" />
            Salvar Configurações de Frete
          </Button>
        </div>
      </form>

      {/* Simulador ao Vivo */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Calculator className="w-4 h-4 text-primary" />
            Simulador de Cotação ao Vivo
          </CardTitle>
          <CardDescription className="text-xs">
            Valide o retorno real da API com base nas regras salvas acima.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSimulate} className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="space-y-1 flex-1 max-w-xs">
              <Label className="text-xs">CEP Destino</Label>
              <Input
                value={simZip}
                maxLength={9}
                onChange={(e) => setSimZip(formatCEP(e.target.value))}
                className="h-9 text-xs font-mono"
              />
            </div>
            <Button type="submit" size="sm" variant="secondary" className="h-9" isLoading={simulating}>
              Testar Cotação
            </Button>
          </form>

          <LoadError message={simError} />

          {simQuotes.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {simQuotes.map((q) => (
                <div
                  key={`${q.carrier}-${q.service}`}
                  className="p-3 rounded-lg border border-border bg-muted/30 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-foreground">{q.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {!q.available
                        ? q.error || 'Sem cotação para este CEP'
                        : q.deliveryDays === 0
                          ? 'Imediato'
                          : `${q.deliveryDays} dia(s) úteis`}
                    </div>
                  </div>
                  <span className={`font-bold ${q.available ? 'text-primary' : 'text-destructive'}`}>
                    {!q.available ? 'Indisponível' : q.price === 0 ? 'Grátis' : formatCurrencyBRL(q.price)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
