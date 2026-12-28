'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { budgetsApi } from '@/lib/api/budgets';
import { catalogApi } from '@/lib/api/catalog';
import { useAuthStore } from '@/lib/stores/authStore';
import { datePlusDays, formatCEP, formatCurrencyBRL, formatDate, formatDocument } from '@/lib/utils/formatters';
import type { Product } from '@/types/catalog';
import type { BudgetStatus, CorporateBudget, CreditStatus, EmailResult, OrderType } from '@/types/ecommerce';
import type { Branch } from '@/types/auth';
import { authApi } from '@/lib/api/auth';
import { canOperateBranch } from '@/lib/utils/branches';
import { EmailResultDialog } from '@/components/orders/EmailResultDialog';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { LoadError } from '@/components/ui/load-error';
import { TableRowsSkeleton } from '@/components/ui/skeleton';
import { trackLoadFailures } from '@/lib/utils/loadFailures';
import {
  FileSpreadsheet,
  Plus,
  Search,
  Send,
  Mail,
  Unlock,
  CheckCircle2,
  XCircle,
  Receipt,
  Eye,
  AlertTriangle,
  Trash2,
  X,
  RefreshCw,
} from 'lucide-react';

interface DraftBudgetItem {
  skuId: string;
  skuCode: string;
  title: string;
  quantity: number;
  customUnitPrice: number;
}

const STATUS_FILTERS: Array<{ value: 'ALL' | BudgetStatus; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'RASCUNHO', label: 'Rascunho' },
  { value: 'AGUARDANDO_APROVACAO', label: 'Aguardando Aprovação' },
  { value: 'APROVADO', label: 'Aprovado' },
  { value: 'FATURADO', label: 'Faturado' },
  { value: 'REJEITADO', label: 'Rejeitado' },
];

const STATUS_LABELS = Object.fromEntries(
  STATUS_FILTERS.map((s) => [s.value, s.label])
) as Record<BudgetStatus, string>;
STATUS_LABELS.CANCELADO = 'Cancelado';

const defaultBranchId = (branches: Branch[]) => (branches.find((b) => b.headquarters) ?? branches[0])?.id ?? '';

const EMPTY_FORM = {
  corporateName: '',
  tradeName: '',
  cnpj: '',
  stateRegistration: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  paymentTermsDays: 30,
  discount: 0,
  shippingAmount: 0,
  notes: '',
  saleType: 'VENDA_A_PRAZO' as OrderType,
  companyId: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
  zipCode: '',
};

/** Aviso da trava de inadimplência com os boletos que faltam quitar */
function CreditLockNotice({ credit }: { credit: CreditStatus }) {
  if (!credit.blocked) return null;
  return (
    <div
      role="alert"
      className="p-3 rounded-lg bg-destructive/10 border border-destructive/40 text-destructive text-xs space-y-1"
    >
      <div className="font-semibold flex items-center gap-1.5">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        Trava de inadimplência: {formatCurrencyBRL(credit.openAmount)} em aberto
      </div>
      <p>O orçamento pode ser feito, mas só vira pedido depois da quitação ou de uma liberação excepcional.</p>
      <ul className="list-disc pl-5">
        {credit.openInvoices.map((i) => (
          <li key={i.orderId}>
            {i.orderNumber}: {formatCurrencyBRL(i.amount)}
            {i.dueDate && `, ${i.overdue ? 'venceu' : 'vence'} em ${formatDate(i.dueDate)}`}
          </li>
        ))}
      </ul>
    </div>
  );
}

function extractErr(err: unknown, fallback: string): { status?: number; message: string } {
  if (err && typeof err === 'object' && 'response' in err) {
    const r = (err as { response?: { status?: number; data?: { message?: string } } }).response;
    return { status: r?.status, message: r?.data?.message || fallback };
  }
  return { message: fallback };
}

export default function BudgetsAdminPage() {
  const { user } = useAuthStore();

  const [budgets, setBudgets] = useState<CorporateBudget[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BudgetStatus>('ALL');

  const [defaultLockAlert, setDefaultLockAlert] = useState<{
    budgetNumber: string;
    cnpj: string;
    corporateName: string;
    message: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [budgetsFailed, setBudgetsFailed] = useState(false);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Create Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchesFailed, setBranchesFailed] = useState(false);
  const [formCredit, setFormCredit] = useState<CreditStatus | null>(null);
  const [formCreditFailed, setFormCreditFailed] = useState(false);
  const [creditAttempt, setCreditAttempt] = useState(0);
  const [draftItems, setDraftItems] = useState<DraftBudgetItem[]>([]);
  const [itemSearch, setItemSearch] = useState('');
  const [selectedSkuId, setSelectedSkuId] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [itemPrice, setItemPrice] = useState(0);

  // Detail, Reject & Invoice Modals
  const [viewingBudget, setViewingBudget] = useState<CorporateBudget | null>(null);
  const [rejectTarget, setRejectTarget] = useState<CorporateBudget | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [invoiceTarget, setInvoiceTarget] = useState<CorporateBudget | null>(null);
  const [invoiceDueDays, setInvoiceDueDays] = useState(30);
  const [invoiceDueDate, setInvoiceDueDate] = useState('');
  const [invoicing, setInvoicing] = useState(false);
  const [viewingCredit, setViewingCredit] = useState<CreditStatus | null>(null);
  const [viewingCreditFailed, setViewingCreditFailed] = useState(false);
  const [releaseReason, setReleaseReason] = useState('');
  const [releasing, setReleasing] = useState(false);
  const [emailResult, setEmailResult] = useState<EmailResult | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    const { orElse, message } = trackLoadFailures();
    try {
      const [bList, pList] = await Promise.all([
        budgetsApi.listBudgets(0, 100),
        orElse('livros', catalogApi.listAllProducts({ active: true }), null),
      ]);
      setBudgets(Array.isArray(bList) ? bList : []);
      if (Array.isArray(pList)) setProducts(pList);
      setProductsError(message('Sem eles não é possível incluir itens no orçamento.'));
      setBudgetsFailed(false);
    } catch (err) {
      setBudgetsFailed(true);
      setActionError(extractErr(err, 'Falha ao carregar orçamentos B2B.').message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadBranches = useCallback(async () => {
    try {
      const list = (await authApi.getCompanies()).filter((c) => c.active !== false && canOperateBranch(user, c.id));
      setBranches(list);
      setBranchesFailed(false);
      setForm((prev) => (prev.companyId ? prev : { ...prev, companyId: defaultBranchId(list) }));
    } catch {
      setBranchesFailed(true);
    }
  }, [user]);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  // Situação do cliente assim que o CPF/CNPJ fica completo
  const documentDigits = form.cnpj.replace(/\D/g, '');
  useEffect(() => {
    setFormCreditFailed(false);
    if (!isCreateOpen || (documentDigits.length !== 11 && documentDigits.length !== 14)) {
      setFormCredit(null);
      return;
    }
    let current = true;
    budgetsApi
      .creditStatus(documentDigits)
      .then((c) => current && setFormCredit(c))
      .catch(() => {
        if (!current) return;
        setFormCredit(null);
        setFormCreditFailed(true);
      });
    return () => {
      current = false;
    };
  }, [documentDigits, isCreateOpen, creditAttempt]);

  const viewingDocument =
    viewingBudget && ['RASCUNHO', 'AGUARDANDO_APROVACAO', 'APROVADO'].includes(viewingBudget.status)
      ? viewingBudget.cnpj
      : null;
  useEffect(() => {
    setViewingCredit(null);
    setViewingCreditFailed(false);
    setReleaseReason('');
    if (!viewingDocument) return;
    let current = true;
    budgetsApi
      .creditStatus(viewingDocument)
      .then((c) => current && setViewingCredit(c))
      .catch(() => current && setViewingCreditFailed(true));
    return () => {
      current = false;
    };
  }, [viewingDocument, creditAttempt]);

  const handleReleaseLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingBudget || !releaseReason.trim()) return;
    setReleasing(true);
    setActionError(null);
    try {
      const updated = await budgetsApi.releaseLock(viewingBudget.id, releaseReason.trim());
      setViewingBudget(updated);
      setDefaultLockAlert(null);
      setActionSuccess(`Orçamento ${updated.budgetNumber} liberado da trava de inadimplência.`);
      await loadData();
    } catch (err) {
      setActionError(extractErr(err, 'Não foi possível liberar o orçamento.').message);
    } finally {
      setReleasing(false);
    }
  };

  const handleSendMirror = async (b: CorporateBudget) => {
    setSendingId(b.id);
    setActionError(null);
    try {
      setEmailResult(await budgetsApi.sendMirror(b.id));
      await loadData();
    } catch (err) {
      setActionError(extractErr(err, 'Não foi possível preparar o espelho do orçamento.').message);
    } finally {
      setSendingId(null);
    }
  };

  const allSkus = useMemo(() => {
    return products.flatMap((p) =>
      (p.skus || []).map((s) => ({
        skuId: s.id,
        skuCode: s.skuCode,
        title: p.title,
        price:
          s.promotionalPrice && s.promotionalPrice > 0 && s.promotionalPrice < s.price
            ? s.promotionalPrice
            : s.price,
      }))
    );
  }, [products]);

  const filteredSkuOptions = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return allSkus.slice(0, 60);
    return allSkus
      .filter((s) => s.title.toLowerCase().includes(q) || s.skuCode.toLowerCase().includes(q))
      .slice(0, 60);
  }, [allSkus, itemSearch]);

  const filteredBudgets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const digits = searchQuery.replace(/\D/g, '');
    return budgets.filter((b) => {
      const matchesStatus = statusFilter === 'ALL' || b.status === statusFilter;
      if (!q) return matchesStatus;
      const matchesText =
        b.budgetNumber.toLowerCase().includes(q) ||
        b.corporateName.toLowerCase().includes(q) ||
        (digits.length > 0 && b.cnpj.replace(/\D/g, '').includes(digits));
      return matchesStatus && matchesText;
    });
  }, [budgets, searchQuery, statusFilter]);

  const {
    page: budgetsPage,
    setPage: setBudgetsPage,
    pageSize: budgetsPageSize,
    setPageSize: setBudgetsPageSize,
    totalItems: budgetsTotalItems,
    totalPages: budgetsTotalPages,
    paginatedItems: paginatedBudgets,
  } = usePagination(filteredBudgets, 15);

  const kpis = useMemo(() => {
    const totalCount = budgets.length;
    const pipelineValue = budgets
      .filter((b) => b.status === 'AGUARDANDO_APROVACAO' || b.status === 'APROVADO')
      .reduce((acc, b) => acc + b.totalAmount, 0);
    const invoicedValue = budgets
      .filter((b) => b.status === 'FATURADO')
      .reduce((acc, b) => acc + b.totalAmount, 0);
    return { totalCount, pipelineValue, invoicedValue };
  }, [budgets]);

  const handleOpenCreate = () => {
    setForm({ ...EMPTY_FORM, companyId: defaultBranchId(branches) });
    setFormCredit(null);
    setDraftItems([]);
    setItemSearch('');
    const first = allSkus[0];
    setSelectedSkuId(first?.skuId || '');
    setItemPrice(first?.price || 0);
    setItemQty(1);
    setIsCreateOpen(true);
  };

  const handleAddDraftItem = () => {
    const sku = allSkus.find((s) => s.skuId === selectedSkuId);
    if (!sku || itemQty < 1) return;
    setDraftItems((prev) => [
      ...prev.filter((i) => i.skuId !== sku.skuId),
      {
        skuId: sku.skuId,
        skuCode: sku.skuCode,
        title: sku.title,
        quantity: itemQty,
        customUnitPrice: itemPrice,
      },
    ]);
  };

  const draftSubtotal = draftItems.reduce(
    (acc, it) => acc + it.customUnitPrice * it.quantity,
    0
  );
  const draftTotal = Math.max(0, draftSubtotal - form.discount + form.shippingAmount);

  const handleCreateBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftItems.length === 0) {
      setActionError('Inclua pelo menos um livro/SKU no orçamento.');
      return;
    }
    setIsSaving(true);
    setActionError(null);
    try {
      await budgetsApi.createBudget({
        corporateName: form.corporateName.trim(),
        tradeName: form.tradeName.trim() || undefined,
        cnpj: form.cnpj.replace(/\D/g, ''),
        stateRegistration: form.stateRegistration.trim() || undefined,
        contactName: form.contactName.trim(),
        contactEmail: form.contactEmail.trim(),
        contactPhone: form.contactPhone.trim() || undefined,
        paymentTermsDays: form.paymentTermsDays,
        discount: form.discount,
        shippingAmount: form.shippingAmount,
        items: draftItems.map((it) => ({
          skuId: it.skuId,
          quantity: it.quantity,
          customUnitPrice: it.customUnitPrice,
          discount: 0,
        })),
        notes: form.notes.trim() || undefined,
        saleType: form.saleType,
        companyId: form.companyId || undefined,
        shippingAddress: {
          street: form.street.trim(),
          number: form.number.trim(),
          complement: form.complement.trim() || undefined,
          neighborhood: form.neighborhood.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          zipCode: form.zipCode,
        },
      });
      setIsCreateOpen(false);
      setActionSuccess('Orçamento B2B criado com sucesso!');
      await loadData();
    } catch (err) {
      setActionError(extractErr(err, 'Erro ao criar orçamento B2B.').message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitApproval = async (b: CorporateBudget) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await budgetsApi.submitBudget(b.id);
      setActionSuccess(`Orçamento ${b.budgetNumber} submetido para aprovação.`);
      await loadData();
    } catch (err) {
      setActionError(extractErr(err, 'Falha ao submeter orçamento.').message);
    }
  };

  const handleApproveBudget = async (b: CorporateBudget) => {
    setDefaultLockAlert(null);
    setActionError(null);
    setActionSuccess(null);
    try {
      await budgetsApi.approveBudget(b.id);
      setActionSuccess(`Orçamento ${b.budgetNumber} aprovado para faturamento.`);
      await loadData();
    } catch (err) {
      const parsed = extractErr(err, 'Não foi possível aprovar o orçamento.');
      if (parsed.message.toLowerCase().includes('inadimpl')) {
        setDefaultLockAlert({
          budgetNumber: b.budgetNumber,
          cnpj: b.cnpj,
          corporateName: b.corporateName,
          message: parsed.message,
        });
      } else {
        setActionError(parsed.message);
      }
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || !rejectReason.trim()) return;
    try {
      await budgetsApi.rejectBudget(rejectTarget.id, rejectReason.trim());
      setRejectTarget(null);
      setRejectReason('');
      setActionSuccess(`Orçamento ${rejectTarget.budgetNumber} rejeitado.`);
      await loadData();
    } catch (err) {
      setActionError(extractErr(err, 'Falha ao rejeitar orçamento.').message);
    }
  };

  const openInvoiceModal = (b: CorporateBudget) => {
    const initialDays = b.paymentTermsDays && b.paymentTermsDays > 0 ? b.paymentTermsDays : 30;
    const initialDate =
      b.dueDate && b.dueDate.slice(0, 10) >= datePlusDays(1)
        ? b.dueDate.slice(0, 10)
        : datePlusDays(initialDays);
    setInvoiceTarget(b);
    setInvoiceDueDays(initialDays);
    setInvoiceDueDate(initialDate);
  };

  const handleConfirmInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceTarget) return;
    setInvoicing(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const updated = await budgetsApi.invoiceBudget(invoiceTarget.id, {
        dueDays: invoiceDueDays,
        dueDate: invoiceDueDate || undefined,
      });
      setActionSuccess(
        `Orçamento ${invoiceTarget.budgetNumber} faturado com boleto para ${
          invoiceDueDate ? formatDate(invoiceDueDate) : `${invoiceDueDays} dia(s)`
        }! Pedido criado: ${updated.invoicedOrderId || 'OK'}`
      );
      setInvoiceTarget(null);
      await loadData();
    } catch (err) {
      setActionError(extractErr(err, 'Falha ao faturar orçamento.').message);
    } finally {
      setInvoicing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <FileSpreadsheet className="w-7 h-7 text-primary" />
            Orçamentos Corporativos B2B
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Cotações institucionais a prazo com trava automática contra inadimplência e conversão em pedido
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Atualizar
          </Button>
          <Button size="sm" onClick={handleOpenCreate}>
            <Plus className="w-4 h-4 mr-1.5" />
            Novo Orçamento B2B
          </Button>
        </div>
      </div>

      {/* Trava de inadimplência */}
      {defaultLockAlert && (
        <div className="p-4 rounded-xl bg-destructive/10 border-2 border-destructive text-destructive space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>TRAVA DE INADIMPLÊNCIA ACIONADA • Orçamento {defaultLockAlert.budgetNumber}</span>
            </div>
            <button
              type="button"
              onClick={() => setDefaultLockAlert(null)}
              className="p-1 hover:bg-destructive/20 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs">
            <strong>{defaultLockAlert.corporateName}</strong> ({formatDocument(defaultLockAlert.cnpj)}):{' '}
            {defaultLockAlert.message} Abra os detalhes do orçamento para ver os boletos em aberto ou liberar.
          </p>
        </div>
      )}

      {actionError && (
        <div className="p-3.5 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center justify-between">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between">
          <span>{actionSuccess}</span>
          <button type="button" onClick={() => setActionSuccess(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-muted-foreground">Total de Orçamentos</span>
            <div className="text-2xl font-bold text-foreground mt-1">{budgetsFailed ? '-' : kpis.totalCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-muted-foreground">Em Aprovação / Aprovados</span>
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
              {budgetsFailed ? '-' : formatCurrencyBRL(kpis.pipelineValue)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-muted-foreground">Faturados a Prazo</span>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {budgetsFailed ? '-' : formatCurrencyBRL(kpis.invoicedValue)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por número ORC-, Razão Social ou CNPJ..."
              className="pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | BudgetStatus)}
            className="flex h-10 rounded-md border border-input bg-card px-3 py-2 text-sm sm:w-56"
          >
            {STATUS_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader className="p-5 pb-3">
          <CardTitle className="text-base">Cotações & Vendas a Prazo</CardTitle>
          <CardDescription>{filteredBudgets.length} orçamento(s) encontrado(s)</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/50 text-muted-foreground text-xs uppercase border-y border-border">
                <tr>
                  <th className="px-5 py-3">Orçamento</th>
                  <th className="px-5 py-3">Instituição / CNPJ</th>
                  <th className="px-5 py-3">Prazo</th>
                  <th className="px-5 py-3">Total</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <TableRowsSkeleton rows={6} columns={6} />
                ) : filteredBudgets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-muted-foreground text-xs">
                      {budgetsFailed
                        ? 'Os orçamentos não foram carregados. Clique em "Atualizar" para tentar de novo.'
                        : 'Nenhum orçamento B2B cadastrado para os filtros selecionados.'}
                    </td>
                  </tr>
                ) : (
                  paginatedBudgets.map((b) => (
                    <tr key={b.id} className="hover:bg-muted/30">
                      <td className="px-5 py-3.5">
                        <div className="font-mono font-semibold text-primary text-xs">{b.budgetNumber}</div>
                        <div className="text-[11px] text-muted-foreground">{formatDate(b.createdAt)}</div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-foreground text-xs">{b.corporateName}</div>
                        <div className="text-[11px] text-muted-foreground font-mono">
                          {formatDocument(b.cnpj)} • {b.contactName}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        <div>{b.saleType === 'CONSIGNADA' ? 'Consignada' : 'A prazo'}</div>
                        <div>{b.paymentTermsDays} dias</div>
                        {b.dueDate && (
                          <div className="text-[11px] text-muted-foreground">
                            Venc: {formatDate(b.dueDate)}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-bold text-foreground">
                        {formatCurrencyBRL(b.totalAmount)}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge
                          variant={
                            b.status === 'REJEITADO'
                              ? 'destructive'
                              : b.status === 'FATURADO' || b.status === 'APROVADO'
                                ? 'default'
                                : 'secondary'
                          }
                          className="text-[10px]"
                        >
                          {STATUS_LABELS[b.status]}
                        </Badge>
                        {b.lockReleasedAt && (
                          <div className="text-[10px] text-amber-700 dark:text-amber-300 mt-1">
                            Liberado da trava
                          </div>
                        )}
                        {b.approvalLinkExpiresAt && (
                          <div className="text-[10px] text-muted-foreground mt-1">
                            Link do comprador vale até {formatDate(b.approvalLinkExpiresAt)}
                          </div>
                        )}
                        {b.buyerDecisionAt && (
                          <div className="text-[10px] text-muted-foreground mt-1">
                            Respondido por {b.buyerDecisionName} em {formatDate(b.buyerDecisionAt)}
                          </div>
                        )}
                        {b.mirrorSentAt && (
                          <div className="text-[10px] text-muted-foreground mt-1">
                            E-mail enviado em {formatDate(b.mirrorSentAt)}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() => setViewingBudget(b)}
                            title="Ver detalhes"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          {b.status !== 'FATURADO' && b.status !== 'REJEITADO' && b.status !== 'CANCELADO' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              isLoading={sendingId === b.id}
                              onClick={() => handleSendMirror(b)}
                            >
                              <Mail className="w-3 h-3 mr-1" />
                              {b.status === 'APROVADO' ? 'Enviar espelho' : 'Enviar ao comprador'}
                            </Button>
                          )}
                          {b.status === 'RASCUNHO' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => handleSubmitApproval(b)}
                            >
                              <Send className="w-3 h-3 mr-1" />
                              Submeter
                            </Button>
                          )}
                          {b.status === 'AGUARDANDO_APROVACAO' && (
                            <>
                              <Button
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => handleApproveBudget(b)}
                              >
                                <CheckCircle2 className="w-3 h-3 mr-1" />
                                Aprovar
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                className="h-7 text-xs"
                                onClick={() => {
                                  setRejectTarget(b);
                                  setRejectReason('');
                                }}
                              >
                                <XCircle className="w-3 h-3 mr-1" />
                                Rejeitar
                              </Button>
                            </>
                          )}
                          {b.status === 'APROVADO' && (
                            <Button
                              size="sm"
                              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700"
                              onClick={() => openInvoiceModal(b)}
                            >
                              <Receipt className="w-3 h-3 mr-1" />
                              Faturar Pedido
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
        <Pagination
          page={budgetsPage}
          totalPages={budgetsTotalPages}
          totalItems={budgetsTotalItems}
          pageSize={budgetsPageSize}
          onPageChange={setBudgetsPage}
          onPageSizeChange={setBudgetsPageSize}
          pageSizeOptions={[10, 15, 30, 50]}
        />
      </Card>

      {/* Modal Novo Orçamento */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-card border border-border w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h2 className="text-base font-bold text-foreground">Novo Orçamento Corporativo B2B</h2>
              <button type="button" onClick={() => setIsCreateOpen(false)}>
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>
            <form onSubmit={handleCreateBudget} className="overflow-y-auto p-5 space-y-5 flex-1">
              <div className="space-y-1">
                <Label className="text-xs" htmlFor="budget-sale-type">
                  Tipo de venda *
                </Label>
                <select
                  id="budget-sale-type"
                  value={form.saleType}
                  onChange={(e) => setForm({ ...form, saleType: e.target.value as OrderType })}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 text-xs"
                >
                  <option value="VENDA_A_PRAZO">
                    A prazo: depois da aprovação, a equipe escolhe o vencimento e fatura
                  </option>
                  <option value="CONSIGNADA">
                    Consignada: quando o comprador aprova pelo link, o pedido já fica pronto para envio
                  </option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs">Razão Social *</Label>
                  <Input
                    required
                    value={form.corporateName}
                    onChange={(e) => setForm({ ...form, corporateName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs" htmlFor="budget-document">
                    CNPJ ou CPF *
                  </Label>
                  <Input
                    id="budget-document"
                    required
                    value={form.cnpj}
                    onChange={(e) => setForm({ ...form, cnpj: formatDocument(e.target.value) })}
                    placeholder="00.000.000/0000-00"
                  />
                </div>
              </div>

              {formCredit && <CreditLockNotice credit={formCredit} />}
              {formCreditFailed && (
                <LoadError
                  message="Não foi possível verificar se este cliente tem boletos em aberto (trava de inadimplência)."
                  onRetry={() => setCreditAttempt((n) => n + 1)}
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Nome Fantasia</Label>
                  <Input
                    value={form.tradeName}
                    onChange={(e) => setForm({ ...form, tradeName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Inscrição Estadual</Label>
                  <Input
                    value={form.stateRegistration}
                    onChange={(e) => setForm({ ...form, stateRegistration: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Prazo Faturamento (dias) *</Label>
                  <select
                    value={form.paymentTermsDays}
                    onChange={(e) => setForm({ ...form, paymentTermsDays: parseInt(e.target.value, 10) })}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 text-xs"
                  >
                    <option value={15}>15 dias</option>
                    <option value={30}>30 dias</option>
                    <option value={45}>45 dias</option>
                    <option value={60}>60 dias</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Contato *</Label>
                  <Input
                    required
                    value={form.contactName}
                    onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">E-mail *</Label>
                  <Input
                    required
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Telefone</Label>
                  <Input
                    value={form.contactPhone}
                    onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                  />
                </div>
              </div>

              <fieldset className="p-4 rounded-xl border border-border space-y-3">
                <legend className="text-xs font-bold uppercase text-primary px-1">Entrega</legend>
                <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                  <div className="sm:col-span-4 space-y-1">
                    <Label className="text-xs" htmlFor="budget-street">
                      Rua *
                    </Label>
                    <Input
                      id="budget-street"
                      required
                      maxLength={255}
                      value={form.street}
                      onChange={(e) => setForm({ ...form, street: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs" htmlFor="budget-number">
                      Número *
                    </Label>
                    <Input
                      id="budget-number"
                      required
                      maxLength={50}
                      value={form.number}
                      onChange={(e) => setForm({ ...form, number: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs" htmlFor="budget-complement">
                      Complemento
                    </Label>
                    <Input
                      id="budget-complement"
                      maxLength={255}
                      value={form.complement}
                      onChange={(e) => setForm({ ...form, complement: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-xs" htmlFor="budget-neighborhood">
                      Bairro *
                    </Label>
                    <Input
                      id="budget-neighborhood"
                      required
                      maxLength={100}
                      value={form.neighborhood}
                      onChange={(e) => setForm({ ...form, neighborhood: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-xs" htmlFor="budget-city">
                      Cidade *
                    </Label>
                    <Input
                      id="budget-city"
                      required
                      maxLength={100}
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs" htmlFor="budget-state">
                      UF *
                    </Label>
                    <Input
                      id="budget-state"
                      required
                      pattern="[A-Za-z]{2}"
                      title="Sigla do estado, com duas letras"
                      maxLength={2}
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value.toUpperCase() })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs" htmlFor="budget-zip">
                      CEP *
                    </Label>
                    <Input
                      id="budget-zip"
                      required
                      pattern="\d{5}-\d{3}"
                      title="CEP com 8 números"
                      value={form.zipCode}
                      onChange={(e) => setForm({ ...form, zipCode: formatCEP(e.target.value) })}
                    />
                  </div>
                </div>
                {branchesFailed && branches.length === 0 && (
                  <LoadError
                    message="Não foi possível carregar as filiais. Sem escolher uma, o orçamento sai pela matriz."
                    onRetry={loadBranches}
                  />
                )}
                {branches.length > 1 && (
                  <div className="space-y-1">
                    <Label className="text-xs" htmlFor="budget-branch">
                      Filial que envia (baixa o estoque dela)
                    </Label>
                    <select
                      id="budget-branch"
                      value={form.companyId}
                      onChange={(e) => setForm({ ...form, companyId: e.target.value })}
                      className="flex h-10 w-full rounded-md border border-input bg-card px-3 text-xs"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </fieldset>

              {/* Itens do Orçamento */}
              <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                <Label className="text-xs font-bold uppercase text-primary block">
                  Itens do Orçamento ({draftItems.length})
                </Label>
                <LoadError message={productsError} onRetry={loadData} />
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-5 space-y-1">
                    <Label className="text-[11px]">Buscar / Selecionar Livro</Label>
                    <Input
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder="Filtrar SKU ou título..."
                      className="h-8 text-xs mb-1"
                    />
                    <select
                      value={selectedSkuId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedSkuId(val);
                        const match = allSkus.find((s) => s.skuId === val);
                        if (match) setItemPrice(match.price);
                      }}
                      className="flex h-9 w-full rounded-md border border-input bg-card px-2 text-xs"
                    >
                      {filteredSkuOptions.map((s) => (
                        <option key={s.skuId} value={s.skuId}>
                          {s.skuCode} — {s.title.slice(0, 60)} ({formatCurrencyBRL(s.price)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-[11px]">Qtd</Label>
                    <Input
                      type="number"
                      min={1}
                      value={itemQty}
                      onChange={(e) => setItemQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <Label className="text-[11px]">Valor Unit. (R$)</Label>
                    <CurrencyInput value={itemPrice} onValueChange={setItemPrice} className="h-9 text-xs" />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="button" size="sm" variant="secondary" className="w-full h-9 text-xs" onClick={handleAddDraftItem}>
                      + Incluir
                    </Button>
                  </div>
                </div>

                {draftItems.length > 0 && (
                  <div className="divide-y divide-border border border-border rounded-lg bg-card">
                    {draftItems.map((it) => (
                      <div key={it.skuId} className="p-2.5 flex items-center justify-between text-xs gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-primary font-semibold mr-2">{it.skuCode}</span>
                          <span className="truncate">{it.title}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span>
                            {it.quantity} × {formatCurrencyBRL(it.customUnitPrice)} ={' '}
                            <strong>{formatCurrencyBRL(it.quantity * it.customUnitPrice)}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setDraftItems((prev) => prev.filter((x) => x.skuId !== it.skuId))}
                            className="text-destructive"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="space-y-1">
                  <Label className="text-xs">Desconto Global (R$)</Label>
                  <CurrencyInput
                    value={form.discount}
                    onValueChange={(discount) => setForm({ ...form, discount })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Frete (R$)</Label>
                  <CurrencyInput
                    value={form.shippingAmount}
                    onValueChange={(shippingAmount) => setForm({ ...form, shippingAmount })}
                  />
                </div>
                <div className="p-2.5 rounded-lg bg-muted text-right">
                  <span className="text-[11px] text-muted-foreground block">Total do Orçamento</span>
                  <span className="text-lg font-bold text-foreground">{formatCurrencyBRL(draftTotal)}</span>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Observações</Label>
                <Input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Condições de empenho, entrega..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isSaving}>
                  Criar Orçamento B2B
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detalhes */}
      {viewingBudget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-card border border-border w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <div>
                <h2 className="font-bold text-base font-mono">{viewingBudget.budgetNumber}</h2>
                <p className="text-xs text-muted-foreground">
                  {viewingBudget.corporateName} • {formatDocument(viewingBudget.cnpj)}
                </p>
              </div>
              <button type="button" onClick={() => setViewingBudget(null)}>
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <span className="text-muted-foreground block">Status</span>
                  <Badge variant="secondary">{STATUS_LABELS[viewingBudget.status]}</Badge>
                </div>
                <div>
                  <span className="text-muted-foreground block">Prazo</span>
                  <strong>{viewingBudget.paymentTermsDays} dias</strong>
                </div>
                <div>
                  <span className="text-muted-foreground block">Vencimento</span>
                  <strong>{viewingBudget.dueDate ? formatDate(viewingBudget.dueDate) : '—'}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground block">Total</span>
                  <strong>{formatCurrencyBRL(viewingBudget.totalAmount)}</strong>
                </div>
              </div>

              {viewingBudget.shippingAddressFormatted && (
                <div>
                  <span className="text-muted-foreground block">Entrega</span>
                  <strong>{viewingBudget.shippingAddressFormatted}</strong>
                </div>
              )}

              {viewingCreditFailed && !viewingBudget.lockReleasedAt && (
                <LoadError
                  message="Não foi possível verificar se este cliente tem boletos em aberto (trava de inadimplência)."
                  onRetry={() => setCreditAttempt((n) => n + 1)}
                />
              )}

              {viewingBudget.lockReleasedAt ? (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200">
                  <strong>Liberado da trava em {formatDate(viewingBudget.lockReleasedAt)}:</strong>{' '}
                  {viewingBudget.lockReleaseReason}
                </div>
              ) : (
                viewingCredit?.blocked && (
                  <>
                    <CreditLockNotice credit={viewingCredit} />
                    <form onSubmit={handleReleaseLock} className="flex flex-col sm:flex-row gap-2 sm:items-end">
                      <div className="flex-1 space-y-1">
                        <Label className="text-xs" htmlFor="release-reason">
                          Liberação excepcional: motivo *
                        </Label>
                        <Input
                          id="release-reason"
                          required
                          maxLength={500}
                          value={releaseReason}
                          onChange={(e) => setReleaseReason(e.target.value)}
                          placeholder="Fica registrado na auditoria com o seu nome"
                        />
                      </div>
                      <Button type="submit" size="sm" variant="outline" isLoading={releasing}>
                        <Unlock className="w-3.5 h-3.5 mr-1.5" />
                        Liberar este orçamento
                      </Button>
                    </form>
                  </>
                )
              )}

              {viewingBudget.rejectionReason && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive">
                  <strong>Motivo da Rejeição:</strong> {viewingBudget.rejectionReason}
                </div>
              )}

              {viewingBudget.invoicedOrderId && (
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
                  <strong>Pedido Faturado ID:</strong>{' '}
                  <span className="font-mono">{viewingBudget.invoicedOrderId}</span>
                </div>
              )}

              <div className="border border-border rounded-lg divide-y divide-border">
                {(viewingBudget.items || []).map((it) => (
                  <div key={it.id} className="p-2.5 flex justify-between gap-2">
                    <div>
                      <span className="font-mono text-primary mr-2">{it.skuCode}</span>
                      <span>{it.productTitle}</span>
                    </div>
                    <span className="font-semibold shrink-0">
                      {it.quantity} × {formatCurrencyBRL(it.unitPrice)} = {formatCurrencyBRL(it.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {emailResult && <EmailResultDialog result={emailResult} onClose={() => setEmailResult(null)} />}

      {/* Modal Faturamento & Vencimento do Boleto */}
      {invoiceTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <form
            onSubmit={handleConfirmInvoice}
            className="bg-card border border-border w-full max-w-md rounded-2xl shadow-2xl p-5 space-y-4"
          >
            <div>
              <h2 className="font-bold text-base">
                Faturar {invoiceTarget.budgetNumber} & Gerar Boleto
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {invoiceTarget.corporateName} • Total:{' '}
                <strong>{formatCurrencyBRL(invoiceTarget.totalAmount)}</strong>
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">Prazo rápido em dias</Label>
              <div className="flex flex-wrap gap-1.5">
                {[15, 30, 45, 60, 90].map((d) => (
                  <Button
                    key={d}
                    type="button"
                    size="sm"
                    variant={invoiceDueDays === d ? 'default' : 'outline'}
                    className="h-7 text-xs"
                    onClick={() => {
                      setInvoiceDueDays(d);
                      setInvoiceDueDate(datePlusDays(d));
                    }}
                  >
                    {d} dias
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Prazo (dias)</Label>
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={invoiceDueDays}
                  onChange={(e) => {
                    const days = Math.max(1, parseInt(e.target.value, 10) || 1);
                    setInvoiceDueDays(days);
                    setInvoiceDueDate(datePlusDays(days));
                  }}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Data de Vencimento do Boleto *</Label>
                <Input
                  type="date"
                  required
                  value={invoiceDueDate}
                  onChange={(e) => setInvoiceDueDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setInvoiceTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" isLoading={invoicing} className="bg-emerald-600 hover:bg-emerald-700">
                Gerar Pedido & Boleto
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Rejeição */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <form
            onSubmit={handleConfirmReject}
            className="bg-card border border-border w-full max-w-md rounded-2xl shadow-2xl p-5 space-y-4"
          >
            <h2 className="font-bold text-base">Rejeitar Orçamento {rejectTarget.budgetNumber}</h2>
            <div className="space-y-1.5">
              <Label className="text-xs">Motivo da Rejeição *</Label>
              <Input
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Informe a justificativa..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="destructive">
                Confirmar Rejeição
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
