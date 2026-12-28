'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { stockApi } from '@/lib/api/stock';
import { catalogApi } from '@/lib/api/catalog';
import { useAuthStore } from '@/lib/stores/authStore';
import { formatCurrencyBRL, formatCNPJ, formatDate } from '@/lib/utils/formatters';
import { canOperateBranch } from '@/lib/utils/branches';
import { resolveSkuAvailableStock, enrichStockMapWithBundles } from '@/lib/utils/catalogHelpers';
import type {
  Company,
  TaxRegime,
  StockTransfer,
  TransferStatus,
  TransferType,
  RomaneioDocument,
  StockMovement,
  StockMovementType,
} from '@/types/stock';
import type { Product } from '@/types/catalog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { LoadError } from '@/components/ui/load-error';
import { TableRowsSkeleton } from '@/components/ui/skeleton';
import { stockQtyLabel, stockQueryBlock, trackLoadFailures, type QueryState } from '@/lib/utils/loadFailures';
import {
  Boxes,
  Truck,
  Building2,
  BookOpenCheck,
  Plus,
  Send,
  PackageCheck,
  FileText,
  Printer,
  Edit2,
  Power,
  RefreshCw,
  Search,
  AlertCircle,
  X,
  Trash2,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';

type StockTab = 'transfers' | 'companies' | 'ledger';

const TRANSFER_STATUS_CONFIG: Record<
  TransferStatus,
  { label: string; className: string }
> = {
  CRIADO: { label: 'Criado', className: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30' },
  RESERVADO: { label: 'Reservado', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  EM_TRANSITO: { label: 'Em Trânsito', className: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30' },
  RECEBIDO: { label: 'Recebido', className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  DIVERGENCIA: { label: 'Divergência', className: 'bg-destructive/15 text-destructive border-destructive/30' },
  CANCELADO: { label: 'Cancelado', className: 'bg-muted text-muted-foreground border-border' },
};

const TRANSFER_TYPE_LABELS: Record<TransferType, string> = {
  REMESSA_EVENTO: 'Remessa p/ Feira/Evento',
  RETORNO_EVENTO: 'Retorno de Evento',
  TRANSFERENCIA_ENTRE_FILIAIS: 'Transferência entre Filiais',
  AJUSTE: 'Ajuste de Estoque',
};

const TAX_REGIME_LABELS: Record<TaxRegime, string> = {
  SIMPLES_NACIONAL: 'Simples Nacional',
  LUCRO_PRESUMIDO: 'Lucro Presumido',
  LUCRO_REAL: 'Lucro Real',
  MEI: 'MEI',
};

const MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  ENTRADA_AVULSA: 'Entrada Avulsa',
  SAIDA_AVULSA: 'Saída Avulsa',
  SAIDA_TRANSFERENCIA: 'Saída Transferência',
  ENTRADA_TRANSFERENCIA: 'Entrada Transferência',
  TRANSFERENCIA_SAIDA: 'Transferência Saída',
  TRANSFERENCIA_ENTRADA: 'Transferência Entrada',
  VENDA_PDV: 'Venda PDV',
  VENDA_ECOMMERCE: 'Venda E-Commerce',
  AJUSTE_CONFERENCIA_CEGA: 'Ajuste Conf. Cega',
  AJUSTE_AUDITORIA: 'Ajuste Auditoria',
  RESERVA: 'Reserva',
  CANCELAMENTO_RESERVA: 'Cancel. Reserva',
  LIBERACAO_RESERVA: 'Liberação Reserva',
};

function truncateText(text: string, maxLen = 48): string {
  if (!text) return '';
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const resp = (err as { response?: { data?: { message?: string } } }).response;
    if (resp?.data?.message) return resp.data.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function parseInsufficientStockError(
  message: string
): { skuCode: string; available?: number; requested?: number } | null {
  const match = message.match(
    /SKU\s+'([^']+)'(?:.*Disponível:\s*(\d+))?(?:.*Solicitado:\s*(\d+))?/i
  );
  if (!match) return null;
  return {
    skuCode: match[1],
    available: match[2] !== undefined ? parseInt(match[2], 10) : undefined,
    requested: match[3] !== undefined ? parseInt(match[3], 10) : undefined,
  };
}

function validateItemsAgainstStock(
  items: Array<{ skuId: string; quantity: number }>,
  stockMap: Record<string, number>
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const item of items) {
    const avail = stockMap[item.skuId] ?? 0;
    if (item.quantity > avail) {
      errors[item.skuId] =
        avail <= 0
          ? 'Sem estoque disponível (0 un).'
          : `Máximo disponível: ${avail} un (solicitado: ${item.quantity} un).`;
    }
  }
  return errors;
}

export default function StockAdminPage() {
  const { user, activeBranchId } = useAuthStore();
  const [activeTab, setActiveTab] = useState<StockTab>('transfers');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  // O aviso pode ser fechado; a tabela continua dizendo que a lista não foi carregada
  const [failedLists, setFailedLists] = useState({ base: false, transfers: false, movements: false });
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Shared datasets
  const [companies, setCompanies] = useState<Company[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoadingBase, setIsLoadingBase] = useState(true);
  const [showInactiveCompanies, setShowInactiveCompanies] = useState(false);

  const activeCompanies = useMemo(() => companies.filter((c) => c.active), [companies]);
  const operableCompanies = useMemo(
    () => activeCompanies.filter((c) => canOperateBranch(user, c.id)),
    [activeCompanies, user]
  );
  const visibleCompanies = useMemo(
    () => (showInactiveCompanies ? companies : activeCompanies),
    [companies, activeCompanies, showInactiveCompanies]
  );

  // Transfers state
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [isLoadingTransfers, setIsLoadingTransfers] = useState(false);
  const [transferCompanyFilter, setTransferCompanyFilter] = useState('');
  const [transferStatusFilter, setTransferStatusFilter] = useState<string>('');
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);

  // Create Transfer modal
  const [isCreateTransferOpen, setIsCreateTransferOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({
    originCompanyId: '',
    destinationCompanyId: '',
    transferType: 'REMESSA_EVENTO' as TransferType,
    notes: '',
    items: [] as Array<{ skuId: string; skuCode: string; title: string; quantity: number; unitPrice: number }>,
  });
  const [selectedSkuToAdd, setSelectedSkuToAdd] = useState('');
  const [skuQuantityToAdd, setSkuQuantityToAdd] = useState(1);
  const [isSubmittingTransfer, setIsSubmittingTransfer] = useState(false);
  const [transferOriginStockMap, setTransferOriginStockMap] = useState<Record<string, number>>({});
  const [originStockQuery, setOriginStockQuery] = useState<QueryState>('loading');
  const [originStockAttempt, setOriginStockAttempt] = useState(0);
  const [transferQtyError, setTransferQtyError] = useState<string | null>(null);
  const [transferItemQtyErrors, setTransferItemQtyErrors] = useState<Record<string, string>>({});

  // Romaneio modal
  const [romaneioModalData, setRomaneioModalData] = useState<RomaneioDocument | null>(null);
  const [isLoadingRomaneio, setIsLoadingRomaneio] = useState(false);

  // Receive modal
  const [receivingTransfer, setReceivingTransfer] = useState<StockTransfer | null>(null);
  const [receivedQuantities, setReceivedQuantities] = useState<Record<string, number>>({});
  const [isSubmittingReceive, setIsSubmittingReceive] = useState(false);

  // Company modal
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [companyForm, setCompanyForm] = useState({
    code: '',
    name: '',
    tradeName: '',
    cnpj: '',
    stateRegistration: '',
    taxRegime: 'SIMPLES_NACIONAL' as TaxRegime,
    headquarters: false,
    street: '',
    number: '',
    neighborhood: '',
    city: '',
    state: '',
    zipCode: '',
  });
  const [isSubmittingCompany, setIsSubmittingCompany] = useState(false);

  // Ledger state
  const [ledgerCompanyId, setLedgerCompanyId] = useState('');
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [isLoadingMovements, setIsLoadingMovements] = useState(false);
  const [movementTypeFilter, setMovementTypeFilter] = useState('');
  const [movementSearch, setMovementSearch] = useState('');
  const [ledgerPage, setLedgerPage] = useState(0);
  const LEDGER_PAGE_SIZE = 30;

  // Map SKU id -> label for Ledger
  const skuCatalog = useMemo(() => {
    const list: Array<{
      id: string;
      skuCode: string;
      title: string;
      price: number;
      availableStock: number;
    }> = [];
    const byId = new Map<string, { skuCode: string; title: string }>();

    products.forEach((p) => {
      (p.skus || []).forEach((s) => {
        const stock = resolveSkuAvailableStock(s, undefined, products);
        list.push({
          id: s.id,
          skuCode: s.skuCode,
          title: `${p.title} (${s.bindingType})`,
          price: s.price || 0,
          availableStock: stock,
        });
        byId.set(s.id, { skuCode: s.skuCode, title: p.title });
      });
    });

    return { list, byId };
  }, [products]);

  const loadBaseData = useCallback(async () => {
    setIsLoadingBase(true);
    const { orElse, message } = trackLoadFailures();
    try {
      const [rawCompanies, rawProducts] = await Promise.all([
        stockApi.listCompanies(),
        orElse('produtos', catalogApi.listAllProducts(), null),
      ]);
      const productsError = message('Sem eles não é possível montar uma remessa. Atualize a página.');
      if (productsError) setErrorBanner(productsError);
      const companyList = Array.isArray(rawCompanies)
        ? rawCompanies
        : (rawCompanies as unknown as { content?: Company[] })?.content ?? [];
      const productList = Array.isArray(rawProducts)
        ? rawProducts
        : (rawProducts as unknown as { content?: Product[] })?.content ?? [];

      setCompanies(companyList);
      if (rawProducts) setProducts(productList);
      setFailedLists((prev) => ({ ...prev, base: false }));

      const activeOnly = companyList.filter((c) => c.active && canOperateBranch(user, c.id));
      if (activeOnly.length > 0) {
        const defaultId =
          activeBranchId && activeOnly.some((c) => c.id === activeBranchId)
            ? activeBranchId
            : activeOnly[0].id;
        setLedgerCompanyId((prev) =>
          prev && activeOnly.some((c) => c.id === prev) ? prev : defaultId
        );
      }
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, 'Falha ao carregar filiais e catálogo.'));
      setFailedLists((prev) => ({ ...prev, base: true }));
    } finally {
      setIsLoadingBase(false);
    }
  }, [activeBranchId, user]);

  const loadTransfers = useCallback(async () => {
    setIsLoadingTransfers(true);
    try {
      const data = await stockApi.listTransfers(transferCompanyFilter || undefined);
      setTransfers(Array.isArray(data) ? data : []);
      setFailedLists((prev) => ({ ...prev, transfers: false }));
    } catch (err) {
      // A lista anterior pode ser de outra filial
      setTransfers([]);
      setFailedLists((prev) => ({ ...prev, transfers: true }));
      setErrorBanner(extractErrorMessage(err, 'Falha ao carregar transferências de estoque.'));
    } finally {
      setIsLoadingTransfers(false);
    }
  }, [transferCompanyFilter]);

  const loadMovements = useCallback(async () => {
    if (!ledgerCompanyId) return;
    setIsLoadingMovements(true);
    try {
      const data = await stockApi.listStockMovements({
        companyId: ledgerCompanyId,
        page: ledgerPage,
        size: LEDGER_PAGE_SIZE,
      });
      setMovements(Array.isArray(data) ? data : []);
      setFailedLists((prev) => ({ ...prev, movements: false }));
    } catch (err) {
      setMovements([]);
      setFailedLists((prev) => ({ ...prev, movements: true }));
      setErrorBanner(extractErrorMessage(err, 'Falha ao carregar extrato do ledger.'));
    } finally {
      setIsLoadingMovements(false);
    }
  }, [ledgerCompanyId, ledgerPage]);

  useEffect(() => {
    loadBaseData();
  }, [loadBaseData]);

  useEffect(() => {
    if (activeTab === 'transfers') {
      loadTransfers();
    } else if (activeTab === 'ledger' && ledgerCompanyId) {
      loadMovements();
    }
  }, [activeTab, loadTransfers, loadMovements, ledgerCompanyId]);

  useEffect(() => {
    if (!isCreateTransferOpen || !transferForm.originCompanyId) {
      setTransferOriginStockMap({});
      return;
    }
    let active = true;
    setOriginStockQuery('loading');
    stockApi
      .getCompanyAvailableStock(transferForm.originCompanyId)
      .then((map) => {
        if (!active) return;
        const enriched = enrichStockMapWithBundles(map, products);
        setTransferOriginStockMap(enriched);
        setOriginStockQuery('ok');
        setTransferQtyError(null);
        setTransferItemQtyErrors((prev) =>
          transferForm.items.length > 0 ? validateItemsAgainstStock(transferForm.items, enriched) : prev
        );
      })
      .catch(() => {
        if (!active) return;
        setTransferOriginStockMap({});
        setOriginStockQuery('failed');
        setTransferQtyError(null);
        setTransferItemQtyErrors({});
      });
    return () => {
      active = false;
    };
  }, [isCreateTransferOpen, transferForm.originCompanyId, originStockAttempt]);

  // --- Transfers Handlers ---
  const handleOpenCreateTransfer = () => {
    setErrorBanner(null);
    setTransferQtyError(null);
    setTransferItemQtyErrors({});
    const origin =
      operableCompanies.find((c) => c.headquarters)?.id || operableCompanies[0]?.id || '';
    const dest = activeCompanies.find((c) => c.id !== origin)?.id || '';
    setTransferForm({
      originCompanyId: origin,
      destinationCompanyId: dest,
      transferType: 'REMESSA_EVENTO',
      notes: '',
      items: [],
    });
    setSelectedSkuToAdd(skuCatalog.list[0]?.id || '');
    setSkuQuantityToAdd(1);
    setIsCreateTransferOpen(true);
  };

  const handleAddTransferItem = () => {
    if (!selectedSkuToAdd || skuQuantityToAdd < 1) return;
    const sku = skuCatalog.list.find((s) => s.id === selectedSkuToAdd);
    if (!sku) return;

    const blocked = stockQueryBlock(originStockQuery);
    if (blocked) {
      setTransferQtyError(blocked);
      return;
    }
    const selectedAvailable = transferOriginStockMap[sku.id] ?? 0;
    const alreadyAdded = transferForm.items.find((i) => i.skuId === sku.id)?.quantity ?? 0;
    if (selectedAvailable <= 0) {
      setTransferQtyError('Sem estoque disponível nesta filial de origem (0 un).');
      return;
    }
    if (alreadyAdded + skuQuantityToAdd > selectedAvailable) {
      const remaining = Math.max(0, selectedAvailable - alreadyAdded);
      setTransferQtyError(
        remaining === 0
          ? `Todo o estoque disponível deste SKU já foi incluído (${selectedAvailable} un).`
          : `Máximo adicional disponível: ${remaining} un (estoque: ${selectedAvailable} un).`
      );
      return;
    }

    setTransferQtyError(null);
    setTransferItemQtyErrors((prev) => {
      const next = { ...prev };
      delete next[sku.id];
      return next;
    });

    setTransferForm((prev) => {
      const existing = prev.items.find((i) => i.skuId === sku.id);
      if (existing) {
        return {
          ...prev,
          items: prev.items.map((i) =>
            i.skuId === sku.id ? { ...i, quantity: i.quantity + skuQuantityToAdd } : i
          ),
        };
      }
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            skuId: sku.id,
            skuCode: sku.skuCode,
            title: sku.title,
            quantity: skuQuantityToAdd,
            unitPrice: sku.price,
          },
        ],
      };
    });
    setSkuQuantityToAdd(1);
  };

  const handleSubmitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setTransferItemQtyErrors({});

    if (!transferForm.originCompanyId || !transferForm.destinationCompanyId) {
      setErrorBanner('Selecione a filial de origem e a filial de destino.');
      return;
    }
    if (transferForm.originCompanyId === transferForm.destinationCompanyId) {
      setErrorBanner('A filial de origem e destino devem ser diferentes.');
      return;
    }
    if (transferForm.items.length === 0) {
      setErrorBanner('Adicione ao menos um item (SKU) para criar a remessa.');
      return;
    }

    setIsSubmittingTransfer(true);
    try {
      const freshStock = await stockApi
        .getCompanyAvailableStock(transferForm.originCompanyId)
        .then((map) => enrichStockMapWithBundles(map, products))
        .catch(() => null);
      // Sem o saldo, quem valida é a API ao criar a remessa
      if (freshStock) {
        setTransferOriginStockMap(freshStock);
        setOriginStockQuery('ok');
      }
      const stockErrors = freshStock ? validateItemsAgainstStock(transferForm.items, freshStock) : {};
      if (Object.keys(stockErrors).length > 0) {
        setTransferItemQtyErrors(stockErrors);
        setErrorBanner('Corrija a quantidade dos itens destacados abaixo antes de criar a remessa.');
        return;
      }

      const created = await stockApi.createTransfer({
        originCompanyId: transferForm.originCompanyId,
        destinationCompanyId: transferForm.destinationCompanyId,
        transferType: transferForm.transferType,
        notes: transferForm.notes || undefined,
        items: transferForm.items.map((i) => ({
          skuId: i.skuId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
        })),
      });
      setTransfers((prev) => [created, ...prev]);
      setIsCreateTransferOpen(false);
      setSuccessBanner(`Remessa ${created.transferNumber} criada com reserva temporária.`);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Erro ao criar transferência de estoque.');
      const parsed = parseInsufficientStockError(msg);
      if (parsed) {
        const matchedItem = transferForm.items.find(
          (i) => i.skuCode.toLowerCase() === parsed.skuCode.toLowerCase()
        );
        if (matchedItem) {
          setTransferItemQtyErrors((prev) => ({
            ...prev,
            [matchedItem.skuId]:
              parsed.available !== undefined
                ? `Disponível: ${parsed.available} un`
                : 'Estoque insuficiente',
          }));
          if (parsed.available !== undefined) {
            setTransferOriginStockMap((prev) => ({
              ...prev,
              [matchedItem.skuId]: parsed.available!,
            }));
          }
        }
      }
      setErrorBanner(msg);
    } finally {
      setIsSubmittingTransfer(false);
    }
  };

  const handleDispatchTransfer = async (transfer: StockTransfer) => {
    if (!confirm(`Confirmar despacho físico da remessa ${transfer.transferNumber}?`)) return;
    setErrorBanner(null);
    setDispatchingId(transfer.id);
    try {
      const updated = await stockApi.dispatchTransfer(transfer.id);
      setTransfers((prev) => prev.map((t) => (t.id === transfer.id ? updated : t)));
      setSuccessBanner(`Remessa ${updated.transferNumber} despachada (Em Trânsito).`);
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, 'Erro ao despachar transferência.'));
    } finally {
      setDispatchingId(null);
    }
  };

  const handleOpenRomaneio = async (transferId: string) => {
    setErrorBanner(null);
    setIsLoadingRomaneio(true);
    try {
      const doc = await stockApi.getRomaneio(transferId);
      setRomaneioModalData(doc);
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, 'Erro ao carregar Romaneio de Transporte.'));
    } finally {
      setIsLoadingRomaneio(false);
    }
  };

  const handleOpenReceive = (transfer: StockTransfer) => {
    setErrorBanner(null);
    const initial: Record<string, number> = {};
    transfer.items.forEach((item) => {
      initial[item.skuId] = item.quantityDispatched || item.quantityRequested;
    });
    setReceivedQuantities(initial);
    setReceivingTransfer(transfer);
  };

  const handleSubmitReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivingTransfer) return;
    setErrorBanner(null);
    setIsSubmittingReceive(true);
    try {
      const updated = await stockApi.receiveTransfer(receivingTransfer.id, receivedQuantities);
      setTransfers((prev) => prev.map((t) => (t.id === receivingTransfer.id ? updated : t)));
      setReceivingTransfer(null);
      setSuccessBanner(
        updated.status === 'DIVERGENCIA'
          ? `Recebimento da remessa ${updated.transferNumber} registrado com divergência.`
          : `Recebimento da remessa ${updated.transferNumber} confirmado no destino.`
      );
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, 'Erro ao confirmar recebimento.'));
    } finally {
      setIsSubmittingReceive(false);
    }
  };

  // --- Companies Handlers ---
  const handleOpenCreateCompany = () => {
    setErrorBanner(null);
    setEditingCompany(null);
    setCompanyForm({
      code: '',
      name: '',
      tradeName: '',
      cnpj: '',
      stateRegistration: '',
      taxRegime: 'SIMPLES_NACIONAL',
      headquarters: false,
      street: '',
      number: '',
      neighborhood: '',
      city: '',
      state: '',
      zipCode: '',
    });
    setIsCompanyModalOpen(true);
  };

  const handleOpenEditCompany = (company: Company) => {
    setErrorBanner(null);
    setEditingCompany(company);
    setCompanyForm({
      code: company.code,
      name: company.name,
      tradeName: company.tradeName || '',
      cnpj: company.cnpj ? formatCNPJ(company.cnpj) : '',
      stateRegistration: company.stateRegistration || '',
      taxRegime: company.taxRegime || 'SIMPLES_NACIONAL',
      headquarters: company.headquarters,
      street: company.address?.street || '',
      number: company.address?.number || '',
      neighborhood: company.address?.neighborhood || '',
      city: company.address?.city || '',
      state: company.address?.state || '',
      zipCode: company.address?.zipCode || '',
    });
    setIsCompanyModalOpen(true);
  };

  const handleSubmitCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    const cleanCnpj = companyForm.cnpj.replace(/\D/g, '');
    if (cleanCnpj && cleanCnpj.length !== 14) {
      setErrorBanner('CNPJ deve conter exatamente 14 dígitos numéricos ou ficar vazio.');
      return;
    }

    const hasAddress =
      companyForm.street ||
      companyForm.number ||
      companyForm.neighborhood ||
      companyForm.city ||
      companyForm.state ||
      companyForm.zipCode;

    const commonPayload = {
      name: companyForm.name.trim(),
      tradeName: companyForm.tradeName.trim() || undefined,
      cnpj: cleanCnpj || undefined,
      stateRegistration: companyForm.stateRegistration.trim() || undefined,
      taxRegime: companyForm.taxRegime,
      headquarters: companyForm.headquarters,
      address: hasAddress
        ? {
            street: companyForm.street.trim() || undefined,
            number: companyForm.number.trim() || undefined,
            neighborhood: companyForm.neighborhood.trim() || undefined,
            city: companyForm.city.trim() || undefined,
            state: companyForm.state.trim() || undefined,
            zipCode: companyForm.zipCode.replace(/\D/g, '') || undefined,
          }
        : undefined,
    };

    setIsSubmittingCompany(true);
    try {
      if (editingCompany) {
        const updated = await stockApi.updateCompany(editingCompany.id, commonPayload);
        setCompanies((prev) => prev.map((c) => (c.id === editingCompany.id ? updated : c)));
        setSuccessBanner(`Filial "${updated.name}" atualizada.`);
      } else {
        const created = await stockApi.createCompany({
          ...commonPayload,
          code: companyForm.code.trim(),
        });
        setCompanies((prev) => [...prev, created]);
        setSuccessBanner(`Filial/Stand "${created.name}" cadastrado.`);
      }
      window.dispatchEvent(new Event('companies-updated'));
      setIsCompanyModalOpen(false);
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, 'Erro ao salvar filial/unidade.'));
    } finally {
      setIsSubmittingCompany(false);
    }
  };

  const handleToggleCompanyStatus = async (company: Company) => {
    const nextActive = !company.active;
    if (!confirm(`Deseja ${nextActive ? 'ativar' : 'inativar'} a unidade "${company.name}"?`)) return;
    setErrorBanner(null);
    try {
      await stockApi.toggleCompanyStatus(company.id, nextActive);
      setCompanies((prev) =>
        prev.map((c) => (c.id === company.id ? { ...c, active: nextActive } : c))
      );
      window.dispatchEvent(new Event('companies-updated'));
      setSuccessBanner(`Status da unidade "${company.name}" alterado para ${nextActive ? 'Ativa' : 'Inativa'}.`);
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, 'Erro ao alterar status da filial.'));
    }
  };

  // Filtered lists
  const filteredTransfers = transfers.filter((t) =>
    transferStatusFilter ? t.status === transferStatusFilter : true
  );

  const {
    page: transfersPage,
    setPage: setTransfersPage,
    pageSize: transfersPageSize,
    setPageSize: setTransfersPageSize,
    totalItems: transfersTotalItems,
    totalPages: transfersTotalPages,
    paginatedItems: paginatedTransfers,
  } = usePagination(filteredTransfers, 15);

  const {
    page: companiesPage,
    setPage: setCompaniesPage,
    pageSize: companiesPageSize,
    setPageSize: setCompaniesPageSize,
    totalItems: companiesTotalItems,
    totalPages: companiesTotalPages,
    paginatedItems: paginatedCompanies,
  } = usePagination(visibleCompanies, 15);

  const filteredMovements = movements.filter((m) => {
    const matchesType = movementTypeFilter ? m.movementType === movementTypeFilter : true;
    const skuInfo = skuCatalog.byId.get(m.skuId);
    const term = movementSearch.trim().toLowerCase();
    const matchesSearch =
      !term ||
      m.skuId.toLowerCase().includes(term) ||
      (m.reason || '').toLowerCase().includes(term) ||
      (skuInfo?.skuCode || '').toLowerCase().includes(term) ||
      (skuInfo?.title || '').toLowerCase().includes(term);
    return matchesType && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Boxes className="w-7 h-7 text-primary" />
            Múltiplos Estoques, Romaneios & Ledger
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Filiais, stands de feiras, remessas com reserva e extrato contábil imutável
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setErrorBanner(null);
              loadBaseData();
              if (activeTab === 'transfers') loadTransfers();
              if (activeTab === 'ledger') loadMovements();
            }}
          >
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Atualizar
          </Button>
          {activeTab === 'transfers' && (
            <Button size="sm" onClick={handleOpenCreateTransfer} disabled={activeCompanies.length < 2}>
              <Plus className="w-4 h-4 mr-1.5" />
              Nova Remessa
            </Button>
          )}
          {activeTab === 'companies' && (
            <Button size="sm" onClick={handleOpenCreateCompany}>
              <Plus className="w-4 h-4 mr-1.5" />
              Nova Filial / Stand
            </Button>
          )}
        </div>
      </div>

      {/* Banners */}
      {errorBanner && (
        <div className="p-3.5 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button onClick={() => setErrorBanner(null)} className="text-destructive/70 hover:text-destructive">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successBanner && (
        <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button onClick={() => setSuccessBanner(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
        <button
          onClick={() => setActiveTab('transfers')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'transfers'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <Truck className="w-4 h-4" />
          Remessas & Romaneios{failedLists.transfers ? '' : ` (${transfers.length})`}
        </button>
        <button
          onClick={() => setActiveTab('companies')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'companies'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Filiais & Stands ({activeCompanies.length})
        </button>
        <button
          onClick={() => setActiveTab('ledger')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'ledger'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <BookOpenCheck className="w-4 h-4" />
          Extrato Ledger Contábil
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: REMESSAS & ROMANEIOS                                           */}
      {/* ===================================================================== */}
      {activeTab === 'transfers' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <Label className="text-xs text-muted-foreground mb-1 block">Filtrar por Filial / Stand</Label>
                <select
                  value={transferCompanyFilter}
                  onChange={(e) => setTransferCompanyFilter(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                >
                  <option value="">Todas as Unidades Ativas</option>
                  {operableCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:w-64">
                <Label className="text-xs text-muted-foreground mb-1 block">Status da Remessa</Label>
                <select
                  value={transferStatusFilter}
                  onChange={(e) => setTransferStatusFilter(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                >
                  <option value="">Todos os Status</option>
                  {Object.entries(TRANSFER_STATUS_CONFIG).map(([key, cfg]) => (
                    <option key={key} value={key}>
                      {cfg.label}
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-5 pb-3">
              <CardTitle className="text-base">Transferências e Remessas de Estoque</CardTitle>
              <CardDescription>
                {filteredTransfers.length} remessa(s) encontrada(s)
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground text-xs uppercase font-medium border-y border-border">
                    <tr>
                      <th className="px-5 py-3">Nº Remessa</th>
                      <th className="px-5 py-3">Origem → Destino</th>
                      <th className="px-5 py-3">Tipo</th>
                      <th className="px-5 py-3">Itens / Valor</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Criada em</th>
                      <th className="px-5 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {isLoadingTransfers ? (
                      <TableRowsSkeleton rows={5} columns={7} />
                    ) : filteredTransfers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-6 py-12 text-center text-muted-foreground">
                          {failedLists.transfers
                            ? 'As remessas não foram carregadas. Clique em "Atualizar" para tentar de novo.'
                            : 'Nenhuma transferência encontrada. Clique em "Nova Remessa" para criar uma.'}
                        </td>
                      </tr>
                    ) : (
                      paginatedTransfers.map((t) => {
                        const statusCfg = TRANSFER_STATUS_CONFIG[t.status] || {
                          label: t.status,
                          className: 'bg-muted text-foreground',
                        };
                        const originName =
                          t.originCompanyName ||
                          companies.find((c) => c.id === t.originCompanyId)?.name ||
                          t.originCompanyId;
                        const destName =
                          t.destinationCompanyName ||
                          companies.find((c) => c.id === t.destinationCompanyId)?.name ||
                          t.destinationCompanyId;

                        return (
                          <tr key={t.id} className="hover:bg-muted/30 transition-colors">
                            <td className="px-5 py-3.5 font-mono font-semibold text-primary text-xs">
                              {t.transferNumber}
                            </td>
                            <td className="px-5 py-3.5 text-xs">
                              <div className="font-medium text-foreground">{originName}</div>
                              <div className="text-muted-foreground">→ {destName}</div>
                            </td>
                            <td className="px-5 py-3.5 text-xs text-muted-foreground">
                              {TRANSFER_TYPE_LABELS[t.transferType] || t.transferType}
                            </td>
                            <td className="px-5 py-3.5 text-xs">
                              <div className="font-semibold text-foreground">{t.totalItems} un</div>
                              <div className="text-muted-foreground">{formatCurrencyBRL(t.totalValue || 0)}</div>
                            </td>
                            <td className="px-5 py-3.5">
                              <Badge variant="outline" className={`text-[11px] ${statusCfg.className}`}>
                                {statusCfg.label}
                              </Badge>
                            </td>
                            <td className="px-5 py-3.5 text-xs text-muted-foreground">
                              {formatDate(t.createdAt, true)}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {(t.status === 'CRIADO' || t.status === 'RESERVADO') && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 text-xs"
                                    isLoading={dispatchingId === t.id}
                                    onClick={() => handleDispatchTransfer(t)}
                                  >
                                    <Send className="w-3.5 h-3.5 mr-1 text-blue-600" />
                                    Despachar
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs"
                                  isLoading={isLoadingRomaneio}
                                  onClick={() => handleOpenRomaneio(t.id)}
                                >
                                  <FileText className="w-3.5 h-3.5 mr-1 text-primary" />
                                  Romaneio
                                </Button>
                                {t.status === 'EM_TRANSITO' && (
                                  <Button
                                    size="sm"
                                    className="h-8 text-xs"
                                    onClick={() => handleOpenReceive(t)}
                                  >
                                    <PackageCheck className="w-3.5 h-3.5 mr-1" />
                                    Receber
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
            <Pagination
              page={transfersPage}
              totalPages={transfersTotalPages}
              totalItems={transfersTotalItems}
              pageSize={transfersPageSize}
              onPageChange={setTransfersPage}
              onPageSizeChange={setTransfersPageSize}
              pageSizeOptions={[10, 15, 30, 50]}
            />
          </Card>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: FILIAIS & STANDS                                               */}
      {/* ===================================================================== */}
      {activeTab === 'companies' && (
        <Card>
          <CardHeader className="p-5 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Unidades Operacionais (Lojas, Depósitos e Stands)</CardTitle>
              <CardDescription>
                Gerencie os centros de estoque e pontos de venda do tenant
              </CardDescription>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showInactiveCompanies}
                onChange={(e) => setShowInactiveCompanies(e.target.checked)}
                className="rounded border-input text-primary"
              />
              Mostrar inativas
            </label>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground text-xs uppercase font-medium border-y border-border">
                  <tr>
                    <th className="px-6 py-3">Código</th>
                    <th className="px-6 py-3">Unidade / Razão Social</th>
                    <th className="px-6 py-3">CNPJ</th>
                    <th className="px-6 py-3">Regime Tributário</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {isLoadingBase ? (
                    <TableRowsSkeleton rows={5} columns={6} />
                  ) : visibleCompanies.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                        {failedLists.base
                          ? 'As filiais não foram carregadas. Clique em "Atualizar" para tentar de novo.'
                          : 'Nenhuma filial ou stand ativo encontrado.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedCompanies.map((c) => (
                      <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-6 py-4 font-mono text-xs font-semibold text-primary">
                          {c.code}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{c.name}</span>
                            {c.headquarters && (
                              <Badge variant="default" className="text-[10px] py-0">
                                Matriz
                              </Badge>
                            )}
                          </div>
                          {c.tradeName && (
                            <div className="text-xs text-muted-foreground">{c.tradeName}</div>
                          )}
                        </td>
                        <td className="px-6 py-4 font-mono text-xs text-muted-foreground">
                          {c.cnpj ? formatCNPJ(c.cnpj) : '-'}
                        </td>
                        <td className="px-6 py-4 text-xs text-muted-foreground">
                          {c.taxRegime ? TAX_REGIME_LABELS[c.taxRegime] : '-'}
                        </td>
                        <td className="px-6 py-4">
                          <Badge variant={c.active ? 'success' : 'secondary'} className="text-[11px]">
                            {c.active ? 'Ativa' : 'Inativa'}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0"
                              onClick={() => handleOpenEditCompany(c)}
                              title="Editar Unidade"
                            >
                              <Edit2 className="w-4 h-4 text-muted-foreground" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className={`h-8 w-8 p-0 ${
                                c.active
                                  ? 'text-destructive hover:bg-destructive/10'
                                  : 'text-emerald-600 hover:bg-emerald-500/10'
                              }`}
                              onClick={() => handleToggleCompanyStatus(c)}
                              title={c.active ? 'Inativar Unidade' : 'Ativar Unidade'}
                            >
                              <Power className="w-4 h-4" />
                            </Button>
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
            page={companiesPage}
            totalPages={companiesTotalPages}
            totalItems={companiesTotalItems}
            pageSize={companiesPageSize}
            onPageChange={setCompaniesPage}
            onPageSizeChange={setCompaniesPageSize}
            pageSizeOptions={[10, 15, 30, 50]}
          />
        </Card>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: EXTRATO DO LEDGER CONTÁBIL DE ESTOQUE                          */}
      {/* ===================================================================== */}
      {activeTab === 'ledger' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Unidade / Filial *</Label>
                <select
                  value={ledgerCompanyId}
                  onChange={(e) => {
                    setLedgerCompanyId(e.target.value);
                    setLedgerPage(0);
                  }}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                >
                  {operableCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Tipo de Movimentação</Label>
                <select
                  value={movementTypeFilter}
                  onChange={(e) => setMovementTypeFilter(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                >
                  <option value="">Todos os Tipos</option>
                  {Object.entries(MOVEMENT_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Buscar SKU ou Motivo</Label>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={movementSearch}
                    onChange={(e) => setMovementSearch(e.target.value)}
                    placeholder="SKU, título, UUID ou motivo..."
                    className="pl-9"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-5 pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Extrato Imutável de Movimentações</CardTitle>
                <CardDescription>
                  Registro contábil auditável (append-only) • Página {ledgerPage + 1}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={ledgerPage === 0 || isLoadingMovements}
                  onClick={() => setLedgerPage((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={movements.length < LEDGER_PAGE_SIZE || isLoadingMovements}
                  onClick={() => setLedgerPage((p) => p + 1)}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground text-xs uppercase font-medium border-y border-border">
                    <tr>
                      <th className="px-5 py-3">Data / Hora</th>
                      <th className="px-5 py-3">Movimentação</th>
                      <th className="px-5 py-3">SKU / Produto</th>
                      <th className="px-5 py-3 text-right">Variação</th>
                      <th className="px-5 py-3 text-right">Saldo Após</th>
                      <th className="px-5 py-3">Motivo / Referência</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {isLoadingMovements ? (
                      <TableRowsSkeleton rows={6} columns={6} />
                    ) : filteredMovements.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                          {failedLists.movements || failedLists.base
                            ? 'O extrato não foi carregado. Clique em "Atualizar" para tentar de novo.'
                            : 'Nenhuma movimentação registrada para os filtros atuais.'}
                        </td>
                      </tr>
                    ) : (
                      filteredMovements.map((m) => {
                        const skuInfo = skuCatalog.byId.get(m.skuId);
                        const isPositive = m.quantityChange >= 0;
                        return (
                          <tr key={m.id} className="hover:bg-muted/30">
                            <td className="px-5 py-3.5 text-xs text-muted-foreground whitespace-nowrap">
                              {formatDate(m.createdAt, true)}
                            </td>
                            <td className="px-5 py-3.5">
                              <Badge variant="outline" className="text-[11px] font-mono">
                                {MOVEMENT_TYPE_LABELS[m.movementType] || m.movementType}
                              </Badge>
                            </td>
                            <td className="px-5 py-3.5 text-xs">
                              {skuInfo ? (
                                <>
                                  <span className="font-mono font-semibold text-primary">
                                    {skuInfo.skuCode}
                                  </span>
                                  <span className="text-muted-foreground"> — {skuInfo.title}</span>
                                </>
                              ) : (
                                <span className="font-mono text-muted-foreground">{m.skuId}</span>
                              )}
                            </td>
                            <td
                              className={`px-5 py-3.5 text-right font-mono font-bold text-xs ${
                                isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'
                              }`}
                            >
                              {isPositive ? `+${m.quantityChange}` : m.quantityChange}
                            </td>
                            <td className="px-5 py-3.5 text-right font-mono font-semibold text-xs text-foreground">
                              {m.balanceAfter} un
                            </td>
                            <td className="px-5 py-3.5 text-xs text-muted-foreground">
                              <div>{m.reason || '-'}</div>
                              {m.referenceId && (
                                <div className="font-mono text-[10px] opacity-75">
                                  Ref: {m.referenceId}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: NOVA REMESSA / TRANSFERÊNCIA                                   */}
      {/* ===================================================================== */}
      {isCreateTransferOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between p-6 border-b border-border">
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Truck className="w-5 h-5 text-primary" />
                Nova Remessa / Transferência de Estoque
              </h2>
              <button
                onClick={() => setIsCreateTransferOpen(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitTransfer} className="overflow-y-auto overflow-x-hidden p-6 space-y-5 flex-1">
              {errorBanner && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorBanner}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Filial de Origem *</Label>
                  <select
                    value={transferForm.originCompanyId}
                    onChange={(e) =>
                      setTransferForm({ ...transferForm, originCompanyId: e.target.value })
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                    required
                  >
                    <option value="">Selecione...</option>
                    {operableCompanies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Filial / Stand de Destino *</Label>
                  <select
                    value={transferForm.destinationCompanyId}
                    onChange={(e) =>
                      setTransferForm({ ...transferForm, destinationCompanyId: e.target.value })
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                    required
                  >
                    <option value="">Selecione...</option>
                    {activeCompanies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Tipo de Operação</Label>
                  <select
                    value={transferForm.transferType}
                    onChange={(e) =>
                      setTransferForm({
                        ...transferForm,
                        transferType: e.target.value as TransferType,
                      })
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                  >
                    {Object.entries(TRANSFER_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Observações / Evento</Label>
                  <Input
                    value={transferForm.notes}
                    onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })}
                    placeholder="Ex: Carga inicial Bienal do Livro"
                  />
                </div>
              </div>

              {/* Adicionar Itens */}
              <div className="p-4 rounded-xl border border-dashed border-border bg-muted/20 space-y-3">
                <Label className="text-xs font-bold uppercase">Adicionar Itens à Remessa</Label>
                {originStockQuery === 'failed' && transferForm.originCompanyId && (
                  <LoadError
                    message="Não foi possível consultar o estoque da filial de origem."
                    onRetry={() => setOriginStockAttempt((n) => n + 1)}
                  />
                )}
                <div className="space-y-2">
                  <select
                    value={selectedSkuToAdd}
                    onChange={(e) => {
                      setSelectedSkuToAdd(e.target.value);
                      setTransferQtyError(null);
                      setSkuQuantityToAdd(1);
                    }}
                    className="flex h-10 w-full min-w-0 max-w-full truncate rounded-md border border-input bg-card px-3 py-2 text-xs"
                  >
                    <option value="">Selecione um SKU...</option>
                    {skuCatalog.list.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.skuCode} — {truncateText(s.title, 46)} ({formatCurrencyBRL(s.price)} • Disp: {stockQtyLabel(originStockQuery, transferOriginStockMap[s.id])})
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const selectedAvailable = selectedSkuToAdd
                      ? (transferOriginStockMap[selectedSkuToAdd] ?? 0)
                      : 0;
                    const alreadyAdded =
                      transferForm.items.find((i) => i.skuId === selectedSkuToAdd)?.quantity ?? 0;
                    const maxAddable = Math.max(0, selectedAvailable - alreadyAdded);
                    return (
                      <div className="flex flex-wrap items-start gap-2">
                        <div className="space-y-1">
                          <Input
                            type="number"
                            min={maxAddable > 0 ? 1 : 0}
                            max={Math.max(1, maxAddable)}
                            disabled={originStockQuery !== 'ok'}
                            value={skuQuantityToAdd}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => {
                              const raw = parseInt(e.target.value, 10);
                              if (!Number.isNaN(raw) && raw > maxAddable) {
                                setSkuQuantityToAdd(Math.max(1, maxAddable));
                                setTransferQtyError(
                                  maxAddable === 0
                                    ? alreadyAdded > 0
                                      ? `Todo o estoque disponível deste SKU já foi incluído (${selectedAvailable} un).`
                                      : 'Sem estoque disponível nesta unidade (0 un).'
                                    : `Quantidade limitada ao disponível (${maxAddable} un).`
                                );
                                return;
                              }
                              setTransferQtyError(null);
                              setSkuQuantityToAdd(Math.max(1, raw || 1));
                            }}
                            className={`w-28 text-xs ${
                              transferQtyError
                                ? 'border-destructive focus-visible:ring-destructive'
                                : ''
                            }`}
                          />
                          {selectedSkuToAdd && (
                            <p
                              className={`text-[10px] ${
                                originStockQuery === 'ok' && selectedAvailable === 0
                                  ? 'text-destructive font-medium'
                                  : 'text-muted-foreground'
                              }`}
                            >
                              {originStockQuery !== 'ok'
                                ? `Disponível: ${stockQtyLabel(originStockQuery, 0)}`
                                : selectedAvailable === 0
                                ? 'Sem estoque disponível'
                                : `Disponível: ${maxAddable} un`}
                            </p>
                          )}
                          {transferQtyError && (
                            <p className="text-[10px] text-destructive font-medium max-w-xs">
                              {transferQtyError}
                            </p>
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-10"
                          onClick={handleAddTransferItem}
                        >
                          <Plus className="w-4 h-4 mr-1" />
                          Inserir
                        </Button>
                      </div>
                    );
                  })()}
                </div>

                {transferForm.items.length > 0 && (
                  <div className="border border-border rounded-lg overflow-x-auto bg-card">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-muted text-muted-foreground">
                        <tr>
                          <th className="p-2.5">SKU / Título</th>
                          <th className="p-2.5 text-right whitespace-nowrap">Qtd</th>
                          <th className="p-2.5 text-right whitespace-nowrap">Subtotal</th>
                          <th className="p-2.5"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {transferForm.items.map((item) => {
                          const avail = transferOriginStockMap[item.skuId] ?? 0;
                          const qtyErr = transferItemQtyErrors[item.skuId];
                          return (
                            <tr key={item.skuId}>
                              <td className="p-2.5 break-words align-top">
                                <span className="font-mono font-semibold text-primary">
                                  {item.skuCode}
                                </span>{' '}
                                — {item.title}
                              </td>
                              <td className="p-2.5 text-right whitespace-nowrap align-top">
                                <Input
                                  type="number"
                                  min={1}
                                  max={Math.max(1, avail)}
                                  disabled={originStockQuery !== 'ok'}
                                  value={item.quantity}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onChange={(e) => {
                                    const raw = parseInt(e.target.value, 10);
                                    if (!Number.isNaN(raw) && raw > avail) {
                                      const clamped = Math.max(1, avail);
                                      setTransferItemQtyErrors((prev) => ({
                                        ...prev,
                                        [item.skuId]:
                                          avail <= 0
                                            ? 'Sem estoque disponível (0 un).'
                                            : `Máximo disponível: ${avail} un.`,
                                      }));
                                      setTransferForm((prev) => ({
                                        ...prev,
                                        items: prev.items.map((i) =>
                                          i.skuId === item.skuId ? { ...i, quantity: clamped } : i
                                        ),
                                      }));
                                      return;
                                    }
                                    const qty = Math.max(1, raw || 1);
                                    setTransferItemQtyErrors((prev) => {
                                      if (!prev[item.skuId]) return prev;
                                      const next = { ...prev };
                                      delete next[item.skuId];
                                      return next;
                                    });
                                    setTransferForm((prev) => ({
                                      ...prev,
                                      items: prev.items.map((i) =>
                                        i.skuId === item.skuId ? { ...i, quantity: qty } : i
                                      ),
                                    }));
                                  }}
                                  className={`w-20 ml-auto h-8 text-right text-xs font-semibold ${
                                    qtyErr
                                      ? 'border-destructive focus-visible:ring-destructive'
                                      : ''
                                  }`}
                                />
                                <div className="text-[10px] text-muted-foreground mt-0.5">
                                  Disp: {stockQtyLabel(originStockQuery, avail)}
                                </div>
                                {qtyErr && (
                                  <div className="text-[10px] text-destructive font-medium max-w-[140px] ml-auto whitespace-normal text-right">
                                    {qtyErr}
                                  </div>
                                )}
                              </td>
                              <td className="p-2.5 text-right align-top">
                                {formatCurrencyBRL(item.quantity * item.unitPrice)}
                              </td>
                              <td className="p-2.5 text-right align-top">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTransferForm((prev) => ({
                                      ...prev,
                                      items: prev.items.filter((i) => i.skuId !== item.skuId),
                                    }));
                                    setTransferItemQtyErrors((prev) => {
                                      const next = { ...prev };
                                      delete next[item.skuId];
                                      return next;
                                    });
                                  }}
                                  className="text-destructive hover:opacity-80 mt-2"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCreateTransferOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isSubmittingTransfer}>
                  Criar Remessa (Reservar)
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: ROMANEIO DE TRANSPORTE (IMPRIMÍVEL)                            */}
      {/* ===================================================================== */}
      {romaneioModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 print:bg-white print:p-0">
          <div className="bg-card border border-border w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] print:shadow-none print:border-0 print:max-h-none">
            <div className="flex items-center justify-between p-5 border-b border-border print:hidden">
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary" />
                Romaneio de Carga #{romaneioModalData.transferNumber}
              </h2>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={() => window.print()}>
                  <Printer className="w-4 h-4 mr-1.5" />
                  Imprimir Romaneio
                </Button>
                <button
                  onClick={() => setRomaneioModalData(null)}
                  className="text-muted-foreground hover:text-foreground p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-6 space-y-5 text-sm print:overflow-visible">
              <div className="flex flex-col sm:flex-row justify-between gap-4 border-b border-border pb-4">
                <div>
                  <p className="text-xs uppercase text-muted-foreground font-semibold">
                    Documento Auxiliar de Expedição
                  </p>
                  <h3 className="text-xl font-bold text-foreground">
                    Romaneio {romaneioModalData.transferNumber}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Tipo: {TRANSFER_TYPE_LABELS[romaneioModalData.transferType] || romaneioModalData.transferType}
                  </p>
                </div>
                <div className="text-xs sm:text-right text-muted-foreground">
                  <p>Emissão: {formatDate(romaneioModalData.dataEmissao, true)}</p>
                  <p className="mt-1">
                    Peso Total:{' '}
                    <strong className="text-foreground">
                      {(romaneioModalData.pesoTotalGramas / 1000).toFixed(2)} kg
                    </strong>
                  </p>
                  <p>
                    Volumes / Exemplares:{' '}
                    <strong className="text-foreground">
                      {romaneioModalData.quantidadeTotalLivros} un
                    </strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-lg bg-muted/40 border border-border">
                  <span className="text-muted-foreground block uppercase font-semibold mb-1">
                    Emitente (Origem)
                  </span>
                  <span className="font-medium text-foreground">{romaneioModalData.emitente}</span>
                </div>
                <div className="p-3 rounded-lg bg-muted/40 border border-border">
                  <span className="text-muted-foreground block uppercase font-semibold mb-1">
                    Destinatário (Destino)
                  </span>
                  <span className="font-medium text-foreground">{romaneioModalData.destinatario}</span>
                </div>
              </div>

              <div className="border border-border rounded-lg overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th className="p-3">SKU</th>
                      <th className="p-3">ISBN</th>
                      <th className="p-3">Título</th>
                      <th className="p-3 text-right">Qtd</th>
                      <th className="p-3 text-right">Peso Unit.</th>
                      <th className="p-3 text-right">Valor Unit.</th>
                      <th className="p-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(romaneioModalData.itens || []).map((item, idx) => (
                      <tr key={idx}>
                        <td className="p-3 font-mono font-semibold">{item.skuCode}</td>
                        <td className="p-3 font-mono text-muted-foreground">{item.isbn || '-'}</td>
                        <td className="p-3">{item.titulo}</td>
                        <td className="p-3 text-right font-semibold">{item.quantidade}</td>
                        <td className="p-3 text-right">{item.pesoUnitarioGramas}g</td>
                        <td className="p-3 text-right">{formatCurrencyBRL(item.precoUnitario)}</td>
                        <td className="p-3 text-right font-semibold">
                          {formatCurrencyBRL(item.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pt-2 border-t border-border">
                <div className="text-xs text-muted-foreground">
                  {romaneioModalData.observacoes && (
                    <span>Obs.: {romaneioModalData.observacoes}</span>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-xs text-muted-foreground block">Valor Total da Carga</span>
                  <span className="text-lg font-bold text-primary">
                    {formatCurrencyBRL(romaneioModalData.valorTotalCarga)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: RECEBIMENTO COM DETECÇÃO DE DIVERGÊNCIA                        */}
      {/* ===================================================================== */}
      {receivingTransfer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-emerald-600" />
                Confirmar Recebimento — {receivingTransfer.transferNumber}
              </h2>
              <button
                onClick={() => setReceivingTransfer(null)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReceive} className="overflow-y-auto p-6 space-y-4 flex-1">
              <p className="text-xs text-muted-foreground">
                Informe a quantidade fisicamente recebida no destino para cada SKU. Divergências são
                sinalizadas automaticamente.
              </p>

              <div className="border border-border rounded-lg overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th className="p-3">SKU / Título</th>
                      <th className="p-3 text-right">Esperado</th>
                      <th className="p-3 text-right">Recebido</th>
                      <th className="p-3 text-right">Divergência</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {receivingTransfer.items.map((item) => {
                      const expected = item.quantityDispatched || item.quantityRequested;
                      const received = receivedQuantities[item.skuId] ?? expected;
                      const diff = received - expected;
                      return (
                        <tr key={item.skuId}>
                          <td className="p-3">
                            <span className="font-mono font-semibold text-primary">
                              {item.skuCode}
                            </span>
                            <div className="text-muted-foreground">{item.title}</div>
                          </td>
                          <td className="p-3 text-right font-semibold">{expected} un</td>
                          <td className="p-3 text-right">
                            <Input
                              type="number"
                              min={0}
                              value={received}
                              onChange={(e) =>
                                setReceivedQuantities((prev) => ({
                                  ...prev,
                                  [item.skuId]: Math.max(0, parseInt(e.target.value) || 0),
                                }))
                              }
                              className="w-24 ml-auto text-right h-8 text-xs"
                            />
                          </td>
                          <td className="p-3 text-right">
                            {diff === 0 ? (
                              <Badge variant="success" className="text-[10px]">
                                OK (0)
                              </Badge>
                            ) : (
                              <Badge variant="destructive" className="text-[10px]">
                                {diff > 0 ? `+${diff}` : diff}
                              </Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReceivingTransfer(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isSubmittingReceive}>
                  Confirmar Recebimento
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CRIAR / EDITAR FILIAL OU STAND                                 */}
      {/* ===================================================================== */}
      {isCompanyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Building2 className="w-5 h-5 text-primary" />
                {editingCompany ? 'Editar Filial / Stand' : 'Cadastrar Filial ou Stand de Feira'}
              </h2>
              <button
                onClick={() => setIsCompanyModalOpen(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitCompany} className="overflow-y-auto p-6 space-y-4 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Código da Unidade *</Label>
                  <Input
                    value={companyForm.code}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, code: e.target.value.toUpperCase() })
                    }
                    placeholder="BIENAL-SP-2026"
                    pattern="^[A-Za-z0-9_-]+$"
                    disabled={!!editingCompany}
                    required
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">Nome / Razão Social *</Label>
                  <Input
                    value={companyForm.name}
                    onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                    placeholder="Stand Bienal do Livro SP"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Nome Fantasia</Label>
                  <Input
                    value={companyForm.tradeName}
                    onChange={(e) => setCompanyForm({ ...companyForm, tradeName: e.target.value })}
                    placeholder="Bienal SP"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">CNPJ (14 dígitos)</Label>
                  <Input
                    value={companyForm.cnpj}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, cnpj: formatCNPJ(e.target.value) })
                    }
                    placeholder="00.000.000/0000-00"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Regime Tributário</Label>
                  <select
                    value={companyForm.taxRegime}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, taxRegime: e.target.value as TaxRegime })
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                  >
                    {Object.entries(TAX_REGIME_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Inscrição Estadual</Label>
                  <Input
                    value={companyForm.stateRegistration}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, stateRegistration: e.target.value })
                    }
                    placeholder="ISENTO ou número IE"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={companyForm.headquarters}
                      onChange={(e) =>
                        setCompanyForm({ ...companyForm, headquarters: e.target.checked })
                      }
                      className="rounded border-input text-primary"
                    />
                    Unidade Matriz (Estoque Central)
                  </label>
                </div>
              </div>

              <div className="border-t border-border pt-4 space-y-3">
                <span className="text-xs font-semibold text-muted-foreground uppercase block">
                  Endereço (Opcional)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-3 space-y-1">
                    <Label className="text-xs">Logradouro</Label>
                    <Input
                      value={companyForm.street}
                      onChange={(e) => setCompanyForm({ ...companyForm, street: e.target.value })}
                      placeholder="Av. Olavo Fontoura"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Número</Label>
                    <Input
                      value={companyForm.number}
                      onChange={(e) => setCompanyForm({ ...companyForm, number: e.target.value })}
                      placeholder="1209"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Bairro</Label>
                    <Input
                      value={companyForm.neighborhood}
                      onChange={(e) =>
                        setCompanyForm({ ...companyForm, neighborhood: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Cidade</Label>
                    <Input
                      value={companyForm.city}
                      onChange={(e) => setCompanyForm({ ...companyForm, city: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">UF</Label>
                    <Input
                      value={companyForm.state}
                      onChange={(e) =>
                        setCompanyForm({ ...companyForm, state: e.target.value.toUpperCase().slice(0, 2) })
                      }
                      placeholder="SP"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">CEP</Label>
                    <Input
                      value={companyForm.zipCode}
                      onChange={(e) => setCompanyForm({ ...companyForm, zipCode: e.target.value })}
                      placeholder="02012-021"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCompanyModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isSubmittingCompany}>
                  {editingCompany ? 'Salvar Alterações' : 'Cadastrar Unidade'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
