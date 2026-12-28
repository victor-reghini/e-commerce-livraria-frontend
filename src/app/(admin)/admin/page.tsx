'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/lib/stores/authStore';
import { useTenantStore } from '@/lib/stores/tenantStore';
import { auditApi } from '@/lib/api/audit';
import { fiscalApi } from '@/lib/api/fiscal';
import type { ApiHealthInfo, ObservabilitySummary, SefazStatus } from '@/types/fiscal';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  BadgePercent,
  Layers,
  Boxes,
  CalendarCheck,
  FileSpreadsheet,
  Receipt,
  Users,
  ShieldCheck,
  TrendingUp,
  ArrowRight,
  BookOpen,
  ShoppingBag,
  Image as ImageIcon,
  Truck,
  CreditCard,
  Settings,
} from 'lucide-react';

export default function AdminDashboardPage() {
  const { user } = useAuthStore();
  const { tenantInfo } = useTenantStore();
  const [apiHealth, setApiHealth] = useState<ApiHealthInfo | null>(null);
  const [sefazStatus, setSefazStatus] = useState<SefazStatus | null>(null);
  const [summary, setSummary] = useState<ObservabilitySummary | null>(null);

  const [checked, setChecked] = useState(false);
  const noData = checked ? 'Indisponível' : 'Verificando...';

  useEffect(() => {
    let active = true;
    Promise.all([
      auditApi.getApiHealth().catch(() => null),
      fiscalApi.consultSefazStatus('SP').catch(() => null),
      auditApi.getObservabilitySummary().catch(() => null),
    ]).then(([healthRes, sefazRes, sumRes]) => {
      if (!active) return;
      setApiHealth(healthRes);
      setSefazStatus(sefazRes);
      setSummary(sumRes);
      setChecked(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const quickStats = [
    {
      title: 'Status do Backend',
      value: apiHealth
        ? `${apiHealth.status}${apiHealth.virtualThreadsActive ? ' — Virtual Threads' : ''}`
        : noData,
      icon: ShieldCheck,
      color: apiHealth?.status === 'UP' ? 'text-emerald-500' : 'text-amber-500',
    },
    {
      title: 'Telemetria ao Vivo',
      value: summary
        ? `${summary.orders_created} pedidos • ${summary.pos_sales_completed} vendas PDV`
        : noData,
      icon: BookOpen,
      color: 'text-primary',
    },
    {
      title: 'Perfil Ativo',
      value: user?.role || 'ADMIN',
      icon: Users,
      color: 'text-purple-500',
    },
    {
      title: 'Status SEFAZ',
      value: sefazStatus
        ? `${sefazStatus.operational ? `Operacional (${sefazStatus.statusCode})` : 'Contingência'} • ${
            sefazStatus.environment === 'production' ? 'Produção' : 'Homologação'
          }`
        : noData,
      icon: Receipt,
      color: sefazStatus?.operational === false ? 'text-rose-500' : 'text-amber-500',
    },
  ];

  const modules = [
    {
      title: 'Gestão de Pedidos',
      description: 'Acompanhar pedidos da loja, balcão, eventos/feiras e representante comercial.',
      href: '/admin/orders',
      icon: ShoppingBag,
    },
    {
      title: 'Catálogo & SKUs',
      description: 'Gestão de títulos, capas, e-books, kits fiscais e importação XLSX/CSV.',
      href: '/admin/catalog',
      icon: Layers,
    },
    {
      title: 'Central de Promoções',
      description: 'Preço Promocional em tabela, em lote ou por planilha, com início e fim opcionais.',
      href: '/admin/promotions',
      icon: BadgePercent,
    },
    {
      title: 'Banners da Loja',
      description: 'Carrossel promocional, destaques, agendamentos e chamadas na vitrine.',
      href: '/admin/banners',
      icon: ImageIcon,
    },
    {
      title: 'Estoque & Romaneio',
      description: 'Transferências entre filiais, reservas e conferência de remessas.',
      href: '/admin/stock',
      icon: Boxes,
    },
    {
      title: 'Feiras & Auditoria Cega',
      description: 'Stands itinerantes, conferência de estoque via bipagem e painel em tempo real.',
      href: '/admin/events',
      icon: CalendarCheck,
    },
    {
      title: 'Orçamentos B2B',
      description: 'Cotações para escolas/órgãos públicos com trava automática de inadimplência.',
      href: '/admin/budgets',
      icon: FileSpreadsheet,
    },
    {
      title: 'Fiscal & NF-e / NFC-e',
      description: 'Emissão de Danfe, monitor SEFAZ, contingência offline e exportação XML.',
      href: '/admin/fiscal',
      icon: Receipt,
    },
    {
      title: 'Frete & Correios',
      description: 'Integração CWS Correios (SEDEX, PAC, Módico), Melhor Envio, CEP e frete grátis.',
      href: '/admin/shipping',
      icon: Truck,
    },
    {
      title: 'Pagamentos (Pagar.me)',
      description: 'Chaves V5, ambiente Sandbox/Produção, webhook, PIX, parcelamento e boleto.',
      href: '/admin/payments',
      icon: CreditCard,
    },
    {
      title: 'Configuração da Livraria',
      description: 'Logo oficial, identidade visual, nome, CNPJ, contatos e textos do rodapé.',
      href: '/admin/settings',
      icon: Settings,
    },
    {
      title: 'Auditoria & Observabilidade',
      description: 'Trilha LGPD/PCI-DSS imutável, Prometheus JVM/HikariCP e saúde Virtual Threads.',
      href: '/admin/audit',
      icon: ShieldCheck,
    },
    {
      title: 'Gestão de Usuários & RBAC',
      description: 'Colaboradores, controle granular de permissões e filiais autorizadas.',
      href: '/admin/users',
      icon: Users,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-xl bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border border-border">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Olá, {user?.name || 'Administrador'}!
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Painel de gestão unificado da livraria ({tenantInfo?.name || 'Livraria Matriz'})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="px-3 py-1 text-xs">
            Multi-Tenant Ativo
          </Badge>
          <Badge variant="default" className="px-3 py-1 text-xs">
            Java 21 / Loom Ready
          </Badge>
        </div>
      </div>

      {/* Quick Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {quickStats.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <Card key={i}>
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{stat.title}</p>
                  <p className="text-sm font-semibold text-foreground mt-1">{stat.value}</p>
                </div>
                <div className={`p-2.5 rounded-lg bg-muted ${stat.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Modules Roadmap Grid */}
      <div>
        <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-primary" />
          Módulos Integrados do Backoffice
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link key={mod.href} href={mod.href} className="group">
                <Card className="h-full transition-all duration-200 hover:shadow-md hover:border-primary/50 group-hover:-translate-y-0.5">
                  <CardHeader className="p-5 pb-3">
                    <div className="flex items-center mb-2">
                      <div className="p-2 rounded-lg bg-primary/10 text-primary">
                        <Icon className="w-5 h-5" />
                      </div>
                    </div>
                    <CardTitle className="text-base group-hover:text-primary transition-colors">
                      {mod.title}
                    </CardTitle>
                    <CardDescription className="text-xs line-clamp-2 mt-1">
                      {mod.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-5 pt-0 flex justify-end">
                    <span className="text-xs font-medium text-primary flex items-center gap-1 group-hover:underline">
                      Acessar módulo <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
