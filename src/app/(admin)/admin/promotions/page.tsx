'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { promotionsApi } from '@/lib/api/promotions';
import { taxonomyApi } from '@/lib/api/taxonomy';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import type { Category, Publisher } from '@/types/catalog';
import type {
  PromotionChange,
  PromotionFilter,
  PromotionImportPreview,
  PromotionItem,
  PromotionPage,
  PromotionStatus,
} from '@/types/promotions';
import { PromotionImportModal } from '@/components/promotions/PromotionImportModal';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination } from '@/components/ui/pagination';
import { LoadError } from '@/components/ui/load-error';
import { TableRowsSkeleton } from '@/components/ui/skeleton';
import { trackLoadFailures } from '@/lib/utils/loadFailures';
import { AlertTriangle, BadgePercent, CheckCircle2, Download, Search, UploadCloud, X } from 'lucide-react';

const STATUS: Record<PromotionStatus, { label: string; className: string; hint: string }> = {
  EM_VIGOR: {
    label: 'Em promoção',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    hint: 'O Preço Promocional está valendo hoje.',
  },
  AGENDADA: {
    label: 'Agendada',
    className: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
    hint: 'Vale o Preço de Capa até a data de início.',
  },
  ENCERRADA: {
    label: 'Encerrada',
    className: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
    hint: 'O prazo terminou: voltou a valer o Preço de Capa.',
  },
  SEM_EFEITO: {
    label: 'Sem efeito',
    className: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    hint: 'O Preço Promocional não é menor que o de Capa, por isso não é aplicado.',
  },
  SEM_PROMOCAO: {
    label: 'Sem promoção',
    className: 'text-muted-foreground',
    hint: 'Vale o Preço de Capa.',
  },
};
const STATUS_ORDER: PromotionStatus[] = ['EM_VIGOR', 'SEM_PROMOCAO', 'AGENDADA', 'ENCERRADA', 'SEM_EFEITO'];

const SELECT_CLASS =
  'h-9 w-full rounded-md border border-input bg-card px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring';

interface Draft {
  promotionalPrice: number | null;
  startsOn: string;
  endsOn: string;
}

const savedValues = (item: PromotionItem): Draft => ({
  promotionalPrice: item.promotionalPrice,
  startsOn: item.startsOn || '',
  endsOn: item.endsOn || '',
});

const sameValues = (a: Draft, b: Draft) =>
  a.promotionalPrice === b.promotionalPrice && a.startsOn === b.startsOn && a.endsOn === b.endsOn;

const discountLabel = (cover: number, promo: number | null) =>
  promo && cover > 0 && promo < cover
    ? `${((1 - promo / cover) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
    : '—';

/** Valor em reais digitado a partir dos centavos, como nas outras telas, mas podendo ficar vazio (sem promoção). */
function PriceInput({
  value,
  onValueChange,
  ...props
}: { value: number | null; onValueChange: (value: number | null) => void } & Omit<
  React.ComponentProps<typeof Input>,
  'value' | 'onChange'
>) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      value={value === null ? '' : formatCurrencyBRL(value)}
      onChange={(e) => {
        const cents = parseInt(e.target.value.replace(/\D/g, '').slice(0, 11) || '0', 10);
        onValueChange(cents > 0 ? cents / 100 : null);
      }}
    />
  );
}

function readError(err: unknown, fallback: string): { message: string; details: Record<string, string[]> } {
  const data = (err as { response?: { data?: { message?: string; validationErrors?: Record<string, string[]> } } })
    ?.response?.data;
  return { message: data?.message || fallback, details: data?.validationErrors || {} };
}

export default function PromotionsAdminPage() {
  const [data, setData] = useState<PromotionPage | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [filter, setFilter] = useState<PromotionFilter>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [categories, setCategories] = useState<Category[]>([]);
  const [publishers, setPublishers] = useState<Publisher[]>([]);
  const [filtersError, setFiltersError] = useState<string | null>(null);
  const [listFailed, setListFailed] = useState(false);

  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkMode, setBulkMode] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [bulkPercent, setBulkPercent] = useState('');
  const [bulkPrice, setBulkPrice] = useState<number | null>(null);
  const [bulkStart, setBulkStart] = useState('');
  const [bulkEnd, setBulkEnd] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string; details?: string[] } | null>(null);
  const [itemErrors, setItemErrors] = useState<Record<string, string[]>>({});
  const [exporting, setExporting] = useState<'xlsx' | 'csv' | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [importPreview, setImportPreview] = useState<{ fileName: string; preview: PromotionImportPreview } | null>(null);

  const requestSeq = useRef(0);
  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    setIsLoading(true);
    try {
      const result = await promotionsApi.list(filter, page - 1, pageSize);
      if (seq !== requestSeq.current) return; // resposta de um filtro que já mudou
      const lastPage = Math.max(1, Math.ceil(result.totalItems / pageSize));
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setData(result);
      setListFailed(false);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      // Itens de outro filtro não podem ficar na tela como se fossem deste
      setData(null);
      setListFailed(true);
      setFeedback({ type: 'error', text: readError(err, 'Não foi possível carregar as promoções.').message });
    } finally {
      if (seq === requestSeq.current) setIsLoading(false);
    }
  }, [filter, page, pageSize]);

  useEffect(() => {
    load();
  }, [load]);

  const loadFilters = useCallback(async () => {
    const { orElse, message } = trackLoadFailures();
    const [cats, pubs] = await Promise.all([
      orElse('categorias', taxonomyApi.listCategories(), null),
      orElse('editoras', taxonomyApi.listPublishers(), null),
    ]);
    if (cats) setCategories(cats);
    if (pubs) setPublishers(pubs);
    setFiltersError(message('Os filtros abaixo estão incompletos.'));
  }, []);

  useEffect(() => {
    loadFilters();
  }, [loadFilters]);

  /** A seleção some ao mudar o filtro: nada fora da vista deve ser alterado em lote sem o dono perceber. */
  const changeFilter = (next: Partial<PromotionFilter>) => {
    setFilter((prev) => ({ ...prev, ...next }));
    setPage(1);
    setSelected(new Set());
  };

  const items = data?.items ?? [];
  const totalItems = data?.totalItems ?? 0;
  const draftCount = Object.keys(drafts).length;
  const pageSelected = items.length > 0 && items.every((i) => selected.has(i.skuId));

  const editDraft = (item: PromotionItem, change: Partial<Draft>) => {
    setDrafts((prev) => {
      const next = { ...(prev[item.skuId] ?? savedValues(item)), ...change };
      const rest = { ...prev };
      delete rest[item.skuId];
      return sameValues(next, savedValues(item)) ? rest : { ...rest, [item.skuId]: next };
    });
    setItemErrors((prev) => {
      const rest = { ...prev };
      delete rest[item.skuId];
      return rest;
    });
  };

  /** Devolve true se gravou. Os erros por item ficam ao lado de cada linha e listados no aviso. */
  const save = async (changes: PromotionChange[]): Promise<boolean> => {
    setIsSaving(true);
    setFeedback(null);
    setItemErrors({});
    try {
      const { updated } = await promotionsApi.update(changes);
      setDrafts((prev) => {
        const rest = { ...prev };
        changes.forEach((c) => delete rest[c.skuId]);
        return rest;
      });
      setFeedback({
        type: 'success',
        text:
          updated === 0
            ? 'Nada mudou: os preços já estavam assim.'
            : `${updated} ${updated === 1 ? 'variação atualizada' : 'variações atualizadas'}.`,
      });
      await load();
      return true;
    } catch (err) {
      const { message, details } = readError(err, 'Não foi possível gravar. Nada foi alterado.');
      setItemErrors(details);
      setFeedback({ type: 'error', text: message, details: Object.values(details).flat() });
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const saveDrafts = () =>
    save(
      Object.entries(drafts).map(([skuId, d]) => ({
        skuId,
        promotionalPrice: d.promotionalPrice,
        startsOn: d.startsOn || null,
        endsOn: d.endsOn || null,
      }))
    );

  const applyBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    const percent = Number(bulkPercent.replace(',', '.'));
    if (bulkMode === 'PERCENT' ? !(percent > 0 && percent < 100) : !bulkPrice) {
      setFeedback({
        type: 'error',
        text: bulkMode === 'PERCENT' ? 'Informe um desconto entre 0% e 100%.' : 'Informe o Preço Promocional.',
      });
      return;
    }
    const value = bulkMode === 'PERCENT' ? { discountPercentage: percent } : { promotionalPrice: bulkPrice };
    const saved = await save(
      [...selected].map((skuId) => ({ skuId, ...value, startsOn: bulkStart || null, endsOn: bulkEnd || null }))
    );
    if (saved) setSelected(new Set());
  };

  const endBulk = async () => {
    const count = selected.size;
    if (!window.confirm(`Encerrar a promoção de ${count} ${count === 1 ? 'variação' : 'variações'}? Volta a valer o Preço de Capa.`)) {
      return;
    }
    if (await save([...selected].map((skuId) => ({ skuId })))) setSelected(new Set());
  };

  const selectAllFiltered = async () => {
    try {
      setSelected(new Set(await promotionsApi.listIds(filter)));
    } catch (err) {
      setFeedback({ type: 'error', text: readError(err, 'Não foi possível selecionar todas.').message });
    }
  };

  const togglePage = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      items.forEach((i) => (pageSelected ? next.delete(i.skuId) : next.add(i.skuId)));
      return next;
    });
  };

  const toggleItem = (skuId: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(skuId)) next.add(skuId);
      return next;
    });
  };

  const exportSheet = async (format: 'xlsx' | 'csv') => {
    setExporting(format);
    try {
      await promotionsApi.downloadSpreadsheet(filter, format);
    } catch {
      setFeedback({ type: 'error', text: 'Não foi possível exportar a planilha.' });
    } finally {
      setExporting(null);
    }
  };

  const readFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setFeedback({ type: 'error', text: 'A planilha passa de 1 MB. Divida em arquivos menores.' });
      return;
    }
    setIsReadingFile(true);
    setFeedback(null);
    try {
      setImportPreview({ fileName: file.name, preview: await promotionsApi.previewImport(file) });
    } catch (err) {
      setFeedback({ type: 'error', text: readError(err, 'Não foi possível ler a planilha.').message });
    } finally {
      setIsReadingFile(false);
    }
  };

  const confirmImport = async (changes: PromotionChange[]) => {
    await save(changes);
    setImportPreview(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <BadgePercent className="w-6 h-6 text-primary" />
            Central de Promoções
          </h1>
          <p className="text-sm text-muted-foreground">
            O Preço Promocional vale na loja, no PDV e nos orçamentos. Sem datas, vale até você encerrar.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => exportSheet('xlsx')} isLoading={exporting === 'xlsx'}>
            <Download className="w-4 h-4 mr-1.5" />
            Exportar Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportSheet('csv')} isLoading={exporting === 'csv'}>
            <Download className="w-4 h-4 mr-1.5" />
            Exportar CSV
          </Button>
          <Button size="sm" onClick={() => fileInputRef.current?.click()} isLoading={isReadingFile}>
            <UploadCloud className="w-4 h-4 mr-1.5" />
            Importar planilha
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.csv"
            className="hidden"
            aria-label="Planilha de promoções"
            onChange={readFile}
          />
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`p-3 rounded-lg border text-sm flex items-start gap-2 ${
            feedback.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-destructive/30 bg-destructive/10 text-destructive'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <p className="font-medium">{feedback.text}</p>
            {feedback.details && feedback.details.length > 0 && (
              <ul className="mt-1 text-xs space-y-0.5 max-h-40 overflow-y-auto">
                {feedback.details.slice(0, 100).map((d) => (
                  <li key={d}>{d}</li>
                ))}
                {feedback.details.length > 100 && <li>… e mais {feedback.details.length - 100}.</li>}
              </ul>
            )}
          </div>
          <button type="button" aria-label="Fechar aviso" onClick={() => setFeedback(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <LoadError message={filtersError} onRetry={loadFilters} />

      <Card>
        <CardContent className="p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <form
            className="relative"
            onSubmit={(e) => {
              e.preventDefault();
              changeFilter({ query: searchText.trim() || undefined });
            }}
          >
            <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onBlur={() => {
                const query = searchText.trim() || undefined;
                if (query !== filter.query) changeFilter({ query });
              }}
              placeholder="Buscar por título, código ou ISBN"
              aria-label="Buscar por título, código ou ISBN"
              className="h-9 pl-8 text-xs"
            />
          </form>
          <select
            aria-label="Situação"
            className={SELECT_CLASS}
            value={filter.status ?? ''}
            onChange={(e) => changeFilter({ status: (e.target.value || undefined) as PromotionStatus | undefined })}
          >
            <option value="">Todas as situações</option>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS[s].label}
                {listFailed ? '' : ` (${data?.counts[s] ?? 0})`}
              </option>
            ))}
          </select>
          <select
            aria-label="Categoria"
            className={SELECT_CLASS}
            value={filter.categoryId ?? ''}
            onChange={(e) => changeFilter({ categoryId: e.target.value || undefined })}
          >
            <option value="">Todas as categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Editora"
            className={SELECT_CLASS}
            value={filter.publisherId ?? ''}
            onChange={(e) => changeFilter({ publisherId: e.target.value || undefined })}
          >
            <option value="">Todas as editoras</option>
            {publishers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {selected.size > 0 && (
        <Card className="border-primary/40">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <strong>
                {selected.size} {selected.size === 1 ? 'variação selecionada' : 'variações selecionadas'}
              </strong>
              {selected.size < totalItems && (
                <button type="button" onClick={selectAllFiltered} className="text-xs text-primary hover:underline">
                  Selecionar todas as {totalItems} deste filtro
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="text-xs text-muted-foreground hover:underline"
              >
                Limpar seleção
              </button>
            </div>
            <form onSubmit={applyBulk} className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <Label htmlFor="bulk-mode" className="text-xs">Aplicar</Label>
                <select
                  id="bulk-mode"
                  className={SELECT_CLASS}
                  value={bulkMode}
                  onChange={(e) => setBulkMode(e.target.value as 'PERCENT' | 'FIXED')}
                >
                  <option value="PERCENT">Desconto em %</option>
                  <option value="FIXED">Preço Promocional fixo</option>
                </select>
              </div>
              <div className="space-y-1 w-32">
                <Label htmlFor="bulk-value" className="text-xs">
                  {bulkMode === 'PERCENT' ? 'Desconto (%)' : 'Preço Promocional'}
                </Label>
                {bulkMode === 'PERCENT' ? (
                  <Input
                    id="bulk-value"
                    inputMode="decimal"
                    placeholder="Ex.: 20"
                    className="h-9 text-xs"
                    value={bulkPercent}
                    onChange={(e) => setBulkPercent(e.target.value)}
                  />
                ) : (
                  <PriceInput
                    id="bulk-value"
                    placeholder="R$ 0,00"
                    className="h-9 text-xs"
                    value={bulkPrice}
                    onValueChange={setBulkPrice}
                  />
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="bulk-start" className="text-xs">Início (opcional)</Label>
                <Input id="bulk-start" type="date" className="h-9 text-xs" value={bulkStart} onChange={(e) => setBulkStart(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="bulk-end" className="text-xs">Último dia (opcional)</Label>
                <Input id="bulk-end" type="date" className="h-9 text-xs" value={bulkEnd} onChange={(e) => setBulkEnd(e.target.value)} />
              </div>
              <Button type="submit" size="sm" className="h-9" isLoading={isSaving}>
                Aplicar às selecionadas
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-9" disabled={isSaving} onClick={endBulk}>
                Encerrar promoção
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {draftCount > 0 && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-950 px-4 py-2.5 text-sm">
          <span className="flex-1">
            {draftCount} {draftCount === 1 ? 'alteração ainda não gravada' : 'alterações ainda não gravadas'}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={isSaving}
            onClick={() => {
              setDrafts({});
              setItemErrors({});
              setFeedback(null);
            }}
          >
            Descartar
          </Button>
          <Button size="sm" isLoading={isSaving} onClick={saveDrafts}>
            Gravar alterações
          </Button>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/50 text-xs text-muted-foreground border-b border-border">
                <tr>
                  <th className="pl-4 pr-2 py-3 w-8">
                    <input
                      type="checkbox"
                      aria-label="Selecionar todas desta página"
                      checked={pageSelected}
                      onChange={togglePage}
                    />
                  </th>
                  <th className="px-3 py-3">Livro</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Preço de Capa</th>
                  <th className="px-3 py-3 whitespace-nowrap">Preço Promocional</th>
                  <th className="px-3 py-3 text-right">Desconto</th>
                  <th className="px-3 py-3">Início</th>
                  <th className="px-3 py-3 whitespace-nowrap">Último dia</th>
                  <th className="px-3 py-3">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading && !data ? (
                  <TableRowsSkeleton rows={8} columns={8} />
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-10 text-center text-muted-foreground">
                      {listFailed ? (
                        <LoadError message="As promoções não foram carregadas." onRetry={load} />
                      ) : (
                        'Nenhuma variação encontrada com estes filtros.'
                      )}
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const draft = drafts[item.skuId];
                    const values = draft ?? savedValues(item);
                    const errors = itemErrors[item.skuId];
                    const onEnter = (e: React.KeyboardEvent) => {
                      if (e.key === 'Enter' && draftCount > 0 && !isSaving) saveDrafts();
                    };
                    return (
                      <tr
                        key={item.skuId}
                        className={errors ? 'bg-destructive/5' : draft ? 'bg-amber-500/5' : 'hover:bg-muted/30'}
                      >
                        <td className="pl-4 pr-2 py-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Selecionar ${item.title} (${item.skuCode})`}
                            checked={selected.has(item.skuId)}
                            onChange={() => toggleItem(item.skuId)}
                          />
                        </td>
                        <td className="px-3 py-2.5 min-w-56">
                          <div className="font-medium text-foreground">{item.title}</div>
                          <div className="text-[11px] text-muted-foreground">
                            <span className="font-mono">{item.skuCode}</span>
                            {item.isbn && item.isbn !== item.skuCode && <> · ISBN {item.isbn}</>}
                            {item.publisherName && <> · {item.publisherName}</>}
                            {item.volume && <> · Vol. {item.volume}</>}
                            {!item.forSale && <strong className="text-amber-700 dark:text-amber-400"> · Fora de venda</strong>}
                          </div>
                          {errors && (
                            <div className="text-[11px] text-destructive mt-0.5">{errors.join(' ')}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">{formatCurrencyBRL(item.price)}</td>
                        <td className="px-3 py-2.5">
                          <PriceInput
                            aria-label={`Preço Promocional de ${item.title} (${item.skuCode})`}
                            placeholder="Sem promoção"
                            className="h-8 w-32 text-xs"
                            value={values.promotionalPrice}
                            onKeyDown={onEnter}
                            onValueChange={(promotionalPrice) =>
                              // Sem preço não há promoção, então as datas saem junto
                              editDraft(
                                item,
                                promotionalPrice === null
                                  ? { promotionalPrice, startsOn: '', endsOn: '' }
                                  : { promotionalPrice }
                              )
                            }
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">{discountLabel(item.price, values.promotionalPrice)}</td>
                        <td className="px-3 py-2.5">
                          <Input
                            type="date"
                            aria-label={`Início da promoção de ${item.title} (${item.skuCode})`}
                            className="h-8 w-36 text-xs"
                            disabled={values.promotionalPrice === null}
                            value={values.startsOn}
                            onKeyDown={onEnter}
                            onChange={(e) => editDraft(item, { startsOn: e.target.value })}
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <Input
                            type="date"
                            aria-label={`Último dia da promoção de ${item.title} (${item.skuCode})`}
                            className="h-8 w-36 text-xs"
                            disabled={values.promotionalPrice === null}
                            value={values.endsOn}
                            onKeyDown={onEnter}
                            onChange={(e) => editDraft(item, { endsOn: e.target.value })}
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge
                            variant="outline"
                            title={STATUS[item.status].hint}
                            className={`text-[11px] whitespace-nowrap ${STATUS[item.status].className}`}
                          >
                            {STATUS[item.status].label}
                          </Badge>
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
          page={page}
          totalPages={Math.max(1, Math.ceil(totalItems / pageSize))}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          pageSizeOptions={[20, 50, 100, 200]}
        />
      </Card>

      {importPreview && (
        <PromotionImportModal
          fileName={importPreview.fileName}
          preview={importPreview.preview}
          isSaving={isSaving}
          onConfirm={confirmImport}
          onClose={() => setImportPreview(null)}
        />
      )}
    </div>
  );
}
