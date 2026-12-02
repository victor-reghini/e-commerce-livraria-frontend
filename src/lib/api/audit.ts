import { apiClient } from './client';
import { maskCPF, maskCreditCard } from '@/lib/utils/formatters';
import type {
  ActuatorHealthInfo,
  ApiHealthInfo,
  AuditLogPage,
  ObservabilitySummary,
  PrometheusMetricsSnapshot,
} from '@/types/fiscal';

export interface AuditQueryParams {
  action?: string;
  resourceType?: string;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
}

export const auditApi = {
  async queryLogs(params: AuditQueryParams = {}): Promise<AuditLogPage> {
    const response = await apiClient.get<AuditLogPage>('/api/v1/audit/logs', {
      params: {
        ...(params.action ? { action: params.action } : {}),
        ...(params.resourceType ? { resourceType: params.resourceType } : {}),
        ...(params.from ? { from: params.from } : {}),
        ...(params.to ? { to: params.to } : {}),
        page: params.page ?? 0,
        size: params.size ?? 20,
      },
    });
    return response.data;
  },

  async listActions(): Promise<string[]> {
    const response = await apiClient.get<string[]>('/api/v1/audit/actions');
    return response.data;
  },

  async listResourceTypes(): Promise<string[]> {
    const response = await apiClient.get<string[]>('/api/v1/audit/resource-types');
    return response.data;
  },

  async getObservabilitySummary(): Promise<ObservabilitySummary> {
    const response = await apiClient.get<ObservabilitySummary>('/api/v1/observability/summary');
    return response.data;
  },

  async getApiHealth(): Promise<ApiHealthInfo> {
    const response = await apiClient.get<ApiHealthInfo>('/api/v1/health');
    return response.data;
  },

  async getActuatorHealth(): Promise<ActuatorHealthInfo> {
    const response = await apiClient.get<ActuatorHealthInfo>('/actuator/health');
    return response.data;
  },

  async getPrometheusMetricsText(): Promise<string> {
    const response = await apiClient.get<string>('/actuator/prometheus', {
      responseType: 'text',
      headers: { Accept: 'text/plain' },
    });
    return response.data;
  },
};

/**
 * Extrai snapshot consolidado das métricas expostas pelo endpoint /actuator/prometheus.
 */
export function parsePrometheusMetrics(raw: string): PrometheusMetricsSnapshot {
  const snapshot: PrometheusMetricsSnapshot = {
    jvmHeapUsedBytes: 0,
    jvmHeapMaxBytes: 0,
    jvmThreadsLive: 0,
    jvmThreadsPeak: 0,
    jvmThreadsDaemon: 0,
    processCpuUsage: 0,
    systemCpuUsage: 0,
    hikariActive: 0,
    hikariIdle: 0,
    hikariPending: 0,
    httpRequestsCount: 0,
    httpAvgLatencyMs: 0,
    totalSeriesCount: 0,
  };

  if (!raw) return snapshot;

  let httpDurationSum = 0;

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    snapshot.totalSeriesCount += 1;
    const match = trimmed.match(/^([a-zA-Z0-9_:]+)(?:\{([^}]*)\})?\s+([+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|NaN)/);
    if (!match) continue;

    const [, metricName, labels = '', valueStr] = match;
    const val = Number(valueStr);
    if (!Number.isFinite(val)) continue;

    if (metricName === 'jvm_memory_used_bytes' && labels.includes('area="heap"')) {
      snapshot.jvmHeapUsedBytes += val;
    } else if (metricName === 'jvm_memory_max_bytes' && labels.includes('area="heap"') && val > 0) {
      snapshot.jvmHeapMaxBytes += val;
    } else if (metricName === 'jvm_threads_live_threads') {
      snapshot.jvmThreadsLive = val;
    } else if (metricName === 'jvm_threads_peak_threads') {
      snapshot.jvmThreadsPeak = val;
    } else if (metricName === 'jvm_threads_daemon_threads') {
      snapshot.jvmThreadsDaemon = val;
    } else if (metricName === 'process_cpu_usage') {
      snapshot.processCpuUsage = val;
    } else if (metricName === 'system_cpu_usage') {
      snapshot.systemCpuUsage = val;
    } else if (metricName === 'hikaricp_connections_active') {
      snapshot.hikariActive += val;
    } else if (metricName === 'hikaricp_connections_idle') {
      snapshot.hikariIdle += val;
    } else if (metricName === 'hikaricp_connections_pending') {
      snapshot.hikariPending += val;
    } else if (metricName === 'http_server_requests_seconds_count') {
      snapshot.httpRequestsCount += val;
    } else if (metricName === 'http_server_requests_seconds_sum') {
      httpDurationSum += val;
    }
  }

  if (snapshot.httpRequestsCount > 0 && httpDurationSum > 0) {
    snapshot.httpAvgLatencyMs = (httpDurationSum / snapshot.httpRequestsCount) * 1000;
  }

  return snapshot;
}

/**
 * Defesa em profundidade no cliente para mascarar dados pessoais/sensíveis em payloads de auditoria.
 */
export function maskSensitiveAuditText(text?: string | null): string {
  if (!text) return '';
  return text
    .replace(/\b(\d{3}\.\d{3}\.\d{3}-\d{2}|\d{11})\b/g, (m) => maskCPF(m))
    .replace(/\b(?:\d[ -]?){13,19}\b/g, (m) => {
      const digits = m.replace(/\D/g, '');
      return digits.length >= 13 && digits.length <= 19 ? maskCreditCard(digits) : m;
    })
    .replace(
      /("(?:password|senha|token|secret|cvv|securityCode|cardNumber)"\s*:\s*)"([^"]*)"/gi,
      '$1"***"'
    );
}
