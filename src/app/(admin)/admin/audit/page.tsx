'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  auditApi,
  maskSensitiveAuditText,
  parsePrometheusMetrics,
} from '@/lib/api/audit';
import { formatDate } from '@/lib/utils/formatters';
import type {
  ActuatorHealthInfo,
  ApiHealthInfo,
  AuditLog,
  ObservabilitySummary,
  PrometheusMetricsSnapshot,
} from '@/types/fiscal';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { apiErrorMessage } from '@/lib/utils/apiError';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadError } from '@/components/ui/load-error';
import { TableCardSkeleton } from '@/components/ui/skeleton';
import { trackLoadFailures } from '@/lib/utils/loadFailures';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  ExternalLink,
  Eye,
  Filter,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  X,
} from 'lucide-react';

type ActiveTab = 'AUDIT' | 'OBSERVABILITY';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

function getActionBadgeClass(action: string): string {
  if (action.includes('CANCEL') || action.includes('BLEED') || action.includes('WITHDRAWAL')) {
    return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
  }
  if (action.includes('FISCAL') || action.includes('PAID')) {
    return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
  }
  if (action.includes('STOCK') || action.includes('ORDER')) {
    return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30';
  }
  return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
}

function formatPrettyJson(raw?: string | null): string {
  if (!raw) return '{}';
  const masked = maskSensitiveAuditText(raw);
  try {
    return JSON.stringify(JSON.parse(masked), null, 2);
  } catch {
    return masked;
  }
}

export default function AuditAdminPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('AUDIT');

  // Audit state
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [page, setPage] = useState(0);
  const pageSize = 20;
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [availableActions, setAvailableActions] = useState<string[]>([]);
  const [availableResources, setAvailableResources] = useState<string[]>([]);

  const [actionFilter, setActionFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('');
  const [fromFilter, setFromFilter] = useState('');
  const [toFilter, setToFilter] = useState('');
  const [quickSearch, setQuickSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  // Observability state
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [summary, setSummary] = useState<ObservabilitySummary | null>(null);
  const [apiHealth, setApiHealth] = useState<ApiHealthInfo | null>(null);
  const [actuatorHealth, setActuatorHealth] = useState<ActuatorHealthInfo | null>(null);
  const [promSnapshot, setPromSnapshot] = useState<PrometheusMetricsSnapshot | null>(null);

  const [filtersError, setFiltersError] = useState<string | null>(null);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  const loadMetadata = useCallback(async () => {
    const { orElse, message } = trackLoadFailures();
    const [actions, resources] = await Promise.all([
      orElse('ações', auditApi.listActions(), null),
      orElse('recursos', auditApi.listResourceTypes(), null),
    ]);
    if (Array.isArray(actions)) setAvailableActions(actions);
    if (Array.isArray(resources)) setAvailableResources(resources);
    setFiltersError(message('Os filtros abaixo estão incompletos.'));
  }, []);

  const [logsError, setLogsError] = useState<string | null>(null);

  const loadLogs = useCallback(
    async (targetPage: number) => {
      setLoadingLogs(true);
      try {
        const res = await auditApi.queryLogs({
          action: actionFilter || undefined,
          resourceType: resourceFilter || undefined,
          from: fromFilter ? new Date(fromFilter).toISOString() : undefined,
          to: toFilter ? new Date(toFilter).toISOString() : undefined,
          page: targetPage,
          size: pageSize,
        });
        setLogs(Array.isArray(res?.logs) ? res.logs : []);
        setTotalElements(res?.totalElements ?? 0);
        setPage(res?.page ?? targetPage);
        setLogsError(null);
      } catch (err: unknown) {
        setLogs([]);
        setTotalElements(0);
        setLogsError(apiErrorMessage(err, 'Não foi possível carregar a trilha de auditoria.'));
      } finally {
        setLoadingLogs(false);
      }
    },
    [actionFilter, resourceFilter, fromFilter, toFilter]
  );

  const loadTelemetry = useCallback(async () => {
    setLoadingTelemetry(true);
    const { orElse, message } = trackLoadFailures();
    try {
      const [sumRes, healthRes, actuatorRes, promText] = await Promise.all([
        orElse('totais de pedidos e vendas', auditApi.getObservabilitySummary(), null),
        orElse('situação da API', auditApi.getApiHealth(), null),
        orElse('saúde dos serviços', auditApi.getActuatorHealth(), null),
        orElse('métricas', auditApi.getPrometheusMetricsText(), ''),
      ]);
      setTelemetryError(message('Os cartões sem valor não foram consultados.'));
      setSummary(sumRes);
      setApiHealth(healthRes);
      setActuatorHealth(actuatorRes);
      setPromSnapshot(promText ? parsePrometheusMetrics(promText) : null);
    } finally {
      setLoadingTelemetry(false);
    }
  }, []);

  useEffect(() => {
    loadMetadata();
    loadLogs(0);
    loadTelemetry();
  }, [loadMetadata, loadLogs, loadTelemetry]);

  useEffect(() => {
    if (!autoRefresh || activeTab !== 'OBSERVABILITY') return;
    const timer = setInterval(() => {
      loadTelemetry();
    }, 15000);
    return () => clearInterval(timer);
  }, [autoRefresh, activeTab, loadTelemetry]);

  const visibleLogs = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (item) =>
        item.userEmail?.toLowerCase().includes(q) ||
        item.resourceId?.toLowerCase().includes(q) ||
        item.action.toLowerCase().includes(q) ||
        item.clientIp?.toLowerCase().includes(q)
    );
  }, [logs, quickSearch]);

  const totalPages = Math.max(1, Math.ceil(totalElements / pageSize));
  const conversionRate = !summary
    ? '-'
    : summary.orders_created > 0
      ? `${((summary.orders_paid / summary.orders_created) * 100).toFixed(1)}%`
      : '0.0%';
  const heapUsedMb = promSnapshot ? Math.round(promSnapshot.jvmHeapUsedBytes / (1024 * 1024)) : 0;
  const heapMaxMb = promSnapshot ? Math.round(promSnapshot.jvmHeapMaxBytes / (1024 * 1024)) : 0;
  const heapPct = heapMaxMb > 0 ? Math.min(100, Math.round((heapUsedMb / heapMaxMb) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-primary" />
            Trilha de Auditoria & Observabilidade
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Conformidade LGPD / PCI-DSS append-only, telemetria Prometheus e saúde do Java 21 Loom
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'OBSERVABILITY' && (
            <Button
              size="sm"
              variant={autoRefresh ? 'default' : 'outline'}
              onClick={() => setAutoRefresh((prev) => !prev)}
            >
              <Activity className="w-4 h-4 mr-1.5" />
              {autoRefresh ? 'Auto-Refresh: 15s' : 'Auto-Refresh: OFF'}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            isLoading={activeTab === 'AUDIT' ? loadingLogs : loadingTelemetry}
            onClick={() => (activeTab === 'AUDIT' ? loadLogs(page) : loadTelemetry())}
          >
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Atualizar
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <Button
          size="sm"
          variant={activeTab === 'AUDIT' ? 'default' : 'outline'}
          onClick={() => setActiveTab('AUDIT')}
        >
          <ShieldCheck className="w-4 h-4 mr-1.5" />
          Trilha de Auditoria{logsError ? '' : ` (${totalElements})`}
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'OBSERVABILITY' ? 'default' : 'outline'}
          onClick={() => setActiveTab('OBSERVABILITY')}
        >
          <Activity className="w-4 h-4 mr-1.5" />
          Observabilidade & Loom
        </Button>
      </div>

      {activeTab === 'AUDIT' && (
        <div className="space-y-4">
          {/* LGPD / PCI-DSS Banner */}
          <div className="p-3.5 rounded-xl border border-primary/25 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-foreground">
              <Lock className="w-4 h-4 text-primary shrink-0" />
              <span>
                <strong>Registro Imutável (LGPD & PCI-DSS):</strong> Operações sensíveis são
                gravadas com isolamento RLS e mascaramento automático de CPF (
                <span className="font-mono">***.456.789-**</span>) e Cartão (
                <span className="font-mono">4111********1111</span>).
              </span>
            </div>
            <Badge variant="outline" className="text-[10px] shrink-0">
              Append-Only
            </Badge>
          </div>

          <LoadError message={filtersError} onRetry={loadMetadata} />

          {/* Filters */}
          <Card>
            <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <div className="space-y-1">
                <Label className="text-[11px]">Ação Auditada</Label>
                <select
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-card px-2.5 text-xs"
                >
                  <option value="">Todas as ações</option>
                  {availableActions.map((act) => (
                    <option key={act} value={act}>
                      {act}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Tipo de Recurso</Label>
                <select
                  value={resourceFilter}
                  onChange={(e) => setResourceFilter(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-card px-2.5 text-xs"
                >
                  <option value="">Todos os recursos</option>
                  {availableResources.map((res) => (
                    <option key={res} value={res}>
                      {res}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">De (Data/Hora)</Label>
                <Input
                  type="datetime-local"
                  value={fromFilter}
                  onChange={(e) => setFromFilter(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Até (Data/Hora)</Label>
                <Input
                  type="datetime-local"
                  value={toFilter}
                  onChange={(e) => setToFilter(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Busca Rápida (E-mail / ID)</Label>
                <Input
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Filtrar página atual..."
                  className="h-9 text-xs"
                />
              </div>

              <div className="flex gap-2">
                <Button size="sm" className="flex-1 h-9" onClick={() => loadLogs(0)}>
                  <Filter className="w-3.5 h-3.5 mr-1" />
                  Filtrar
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9"
                  onClick={() => {
                    setActionFilter('');
                    setResourceFilter('');
                    setFromFilter('');
                    setToFilter('');
                    setQuickSearch('');
                  }}
                >
                  Limpar
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Table */}
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              {loadingLogs ? (
                <TableCardSkeleton rows={8} columns={6} />
              ) : logsError ? (
                <p role="alert" className="p-10 text-center text-xs text-destructive">
                  {logsError}
                </p>
              ) : visibleLogs.length === 0 ? (
                <div className="p-10 text-center text-xs text-muted-foreground">
                  Nenhum evento de auditoria encontrado para os filtros selecionados.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                      <th className="py-3 px-4 font-semibold">Data / Hora</th>
                      <th className="py-3 px-4 font-semibold">Operador</th>
                      <th className="py-3 px-4 font-semibold">IP Origem</th>
                      <th className="py-3 px-4 font-semibold">Ação</th>
                      <th className="py-3 px-4 font-semibold">Recurso / ID</th>
                      <th className="py-3 px-4 font-semibold text-right">Payload</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visibleLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-muted/20">
                        <td className="py-3 px-4 whitespace-nowrap text-muted-foreground">
                          {formatDate(log.createdAt, true)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-foreground">
                            {log.userEmail || 'Sistema / Anônimo'}
                          </div>
                          {log.userRole && (
                            <Badge variant="outline" className="text-[10px] mt-0.5">
                              {log.userRole}
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground">
                          {log.clientIp || '-'}
                        </td>
                        <td className="py-3 px-4">
                          <Badge className={`text-[10px] ${getActionBadgeClass(log.action)}`}>
                            {log.action}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-foreground">{log.resourceType}</div>
                          {log.resourceId && (
                            <span
                              title={log.resourceId}
                              className="font-mono text-[11px] text-muted-foreground"
                            >
                              {log.resourceId.slice(0, 12)}...
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => setSelectedLog(log)}
                          >
                            <Eye className="w-3.5 h-3.5 mr-1" />
                            Detalhes
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>

            <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Página {page + 1} de {totalPages} • {totalElements} registro(s)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2"
                  disabled={page <= 0 || loadingLogs}
                  onClick={() => loadLogs(page - 1)}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2"
                  disabled={page + 1 >= totalPages || loadingLogs}
                  onClick={() => loadLogs(page + 1)}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'OBSERVABILITY' && (
        <div className="space-y-6">
          <LoadError message={telemetryError} />

          {/* Health & Loom Virtual Threads */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Status Geral API</span>
                  <Server className="w-4 h-4 text-primary" />
                </div>
                <div className="text-xl font-extrabold text-foreground">
                  {apiHealth?.status || actuatorHealth?.status || 'INDISPONÍVEL'}
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {apiHealth?.application || '-'} ({apiHealth?.environment || '-'})
                </span>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Java 21 Virtual Threads</span>
                  <Cpu className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="text-xl font-extrabold text-foreground">
                  {apiHealth?.virtualThreadsActive ? 'Loom Ativo' : 'Indisponível'}
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Tenant: {apiHealth?.currentTenantId?.slice(0, 12) || '-'}
                </span>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Taxa de Conversão</span>
                  <Activity className="w-4 h-4 text-blue-500" />
                </div>
                <div className="text-xl font-extrabold text-foreground">{conversionRate}</div>
                <span className="text-[11px] text-muted-foreground">
                  {summary?.orders_paid ?? '-'} pagos / {summary?.orders_created ?? '-'} pedidos
                </span>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Vendas PDV & Fiscais</span>
                  <Database className="w-4 h-4 text-purple-500" />
                </div>
                <div className="text-xl font-extrabold text-foreground">
                  {summary?.pos_sales_completed ?? '-'} PDV
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {summary?.fiscal_invoices_canceled ?? '-'} nota(s) cancelada(s)
                </span>
              </CardContent>
            </Card>
          </div>

          {/* Prometheus JVM / HikariCP / HTTP Telemetry */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Saúde JVM & Threads (Prometheus)</CardTitle>
                <CardDescription className="text-xs">
                  Memória Heap alocada, concorrência e utilização de CPU do backend
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Memória Heap JVM</span>
                    <span className="font-mono font-semibold text-foreground">
                      {promSnapshot ? `${heapUsedMb} MB / ${heapMaxMb || '-'} MB (${heapPct}%)` : '-'}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${heapPct}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-border">
                  <div>
                    <span className="text-muted-foreground block">Threads Ativas</span>
                    <span className="text-base font-bold">{promSnapshot?.jvmThreadsLive ?? '-'}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Pico de Threads</span>
                    <span className="text-base font-bold">{promSnapshot?.jvmThreadsPeak ?? '-'}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Threads Daemon</span>
                    <span className="text-base font-bold">{promSnapshot?.jvmThreadsDaemon ?? '-'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                  <div>
                    <span className="text-muted-foreground block">CPU do Processo JVM</span>
                    <span className="font-mono font-semibold">
                      {promSnapshot ? `${(promSnapshot.processCpuUsage * 100).toFixed(1)}%` : '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">CPU Total do Sistema</span>
                    <span className="font-mono font-semibold">
                      {promSnapshot ? `${(promSnapshot.systemCpuUsage * 100).toFixed(1)}%` : '-'}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Pool PostgreSQL (HikariCP) & HTTP</CardTitle>
                <CardDescription className="text-xs">
                  Conexões ao banco multi-tenant com RLS e vazão de requisições
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg bg-muted/40 border border-border">
                    <span className="text-muted-foreground block">Ativas</span>
                    <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                      {promSnapshot?.hikariActive ?? '-'}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/40 border border-border">
                    <span className="text-muted-foreground block">Ociosas</span>
                    <span className="text-lg font-extrabold text-foreground">
                      {promSnapshot?.hikariIdle ?? '-'}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/40 border border-border">
                    <span className="text-muted-foreground block">Aguardando</span>
                    <span className="text-lg font-extrabold text-amber-600 dark:text-amber-400">
                      {promSnapshot?.hikariPending ?? '-'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                  <div>
                    <span className="text-muted-foreground block">Requisições HTTP Acumuladas</span>
                    <span className="text-base font-bold">
                      {promSnapshot ? Math.round(promSnapshot.httpRequestsCount) : '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Latência Média HTTP</span>
                    <span className="text-base font-bold font-mono">
                      {promSnapshot ? `${promSnapshot.httpAvgLatencyMs.toFixed(2)} ms` : '-'}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-border flex flex-wrap gap-2">
                  <a
                    href={`${API_BASE_URL}/actuator/prometheus`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card hover:bg-muted px-3 py-1.5 text-xs font-medium transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-primary" />
                    Abrir Métricas Prometheus
                  </a>
                  <a
                    href={`${API_BASE_URL}/actuator/health`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card hover:bg-muted px-3 py-1.5 text-xs font-medium transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-primary" />
                    Abrir Actuator Health
                  </a>
                  <a
                    href={`${API_BASE_URL}/api/v1/health`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card hover:bg-muted px-3 py-1.5 text-xs font-medium transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-primary" />
                    Abrir Diagnóstico API
                  </a>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Payload Inspection Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Detalhes do Evento de Auditoria
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {selectedLog.action} • {selectedLog.resourceType} •{' '}
                  {formatDate(selectedLog.createdAt, true)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                aria-label="Fechar detalhes da auditoria"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs border-y border-border py-3">
              <div>
                <span className="text-muted-foreground block">Operador</span>
                <span className="font-medium">{selectedLog.userEmail || 'Sistema'}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">ID do Recurso</span>
                <span className="font-mono break-all">{selectedLog.resourceId || '-'}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-foreground block">
                Payload Sanitizado (LGPD / PCI-DSS)
              </span>
              <pre className="p-3 rounded-lg bg-muted/60 border border-border text-[11px] font-mono overflow-auto max-h-72 whitespace-pre-wrap break-all">
                {formatPrettyJson(selectedLog.detailsJson)}
              </pre>
            </div>

            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setSelectedLog(null)}>
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
