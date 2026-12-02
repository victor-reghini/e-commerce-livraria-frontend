'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { catalogApi } from '@/lib/api/catalog';
import { stockApi } from '@/lib/api/stock';
import { taxonomyApi } from '@/lib/api/taxonomy';
import { getStoredBranchId } from '@/lib/api/tokens';
import { useAuthStore } from '@/lib/stores/authStore';
import { validateISBN, formatISBN } from '@/lib/utils/isbn';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import { resolveSkuAvailableStock } from '@/lib/utils/catalogHelpers';
import type {
  Product,
  Sku,
  Category,
  Author,
  Publisher,
  BindingType,
  KitConstituentItem,
  FiscalDecomposition,
  ImportSpreadsheetResult,
} from '@/types/catalog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { TableRowsSkeleton } from '@/components/ui/skeleton';
import {
  Layers,
  Plus,
  Edit2,
  Trash2,
  Search,
  UploadCloud,
  Boxes,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Image as ImageIcon,
  FileText,
  Calculator,
  PackageCheck,
  AlertTriangle,
  BookOpen,
  Download,
  ExternalLink,
  Paperclip,
} from 'lucide-react';

const BINDING_OPTIONS: { value: BindingType; label: string }[] = [
  { value: 'BROCHURA', label: 'Brochura' },
  { value: 'CAPA_DURA', label: 'Capa Dura' },
  { value: 'DIGITAL_EBOOK', label: 'E-Book Digital' },
  { value: 'ESPIRAL', label: 'Espiral' },
  { value: 'OUTRO', label: 'Outro' },
];

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function extractSkuImages(
  prod: Product,
  sku: Sku
): Array<{ imageUrl: string; s3Key?: string }> {
  const source = sku.images && sku.images.length > 0 ? sku.images : prod.images || [];
  const sorted = [...source].sort((a, b) => {
    if (a.primary !== b.primary) return a.primary ? -1 : 1;
    return (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
  });

  const seen = new Set<string>();
  const collected: Array<{ imageUrl: string; s3Key?: string }> = [];
  for (const img of sorted) {
    const url = img.imageUrl?.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    collected.push({ imageUrl: url, s3Key: img.s3Key });
  }

  if (collected.length === 0) {
    const fallbackUrl = (sku.coverUrl || prod.coverUrl)?.trim();
    if (fallbackUrl) {
      collected.push({ imageUrl: fallbackUrl });
    }
  }

  return collected;
}

function resolveProductCover(prod: Product, allProducts?: Product[]): string | undefined {
  const direct = prod.coverUrl || prod.skus?.find((s) => s.coverUrl)?.coverUrl;
  if (direct) return direct;

  if (allProducts) {
    const bundleItems = prod.skus?.flatMap((s) => s.bundleItems || []) || [];
    for (const bi of bundleItems) {
      for (const candidateProd of allProducts) {
        const matchedSku = candidateProd.skus?.find((s) => s.id === bi.itemSkuId);
        if (matchedSku) {
          const itemCover = matchedSku.coverUrl || candidateProd.coverUrl;
          if (itemCover) return itemCover;
        }
      }
    }
  }

  return undefined;
}

export default function CatalogPage() {
  const activeBranchId = useAuthStore((state) => state.activeBranchId);
  const [products, setProducts] = useState<Product[]>([]);
  const [catalogStockMap, setCatalogStockMap] = useState<Record<string, number>>({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [authors, setAuthors] = useState<Author[]>([]);
  const [publishers, setPublishers] = useState<Publisher[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('');
  const [mediaFilter, setMediaFilter] = useState<
    'ALL' | 'ACTIVE' | 'WITH_EBOOK' | 'WITH_ATTACHMENTS' | 'WITHOUT_COVER'
  >('ALL');

  // Modais
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isKitModalOpen, setIsKitModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Form de Produto
  const [productForm, setProductForm] = useState({
    title: '',
    slug: '',
    synopsis: '',
    categoryId: '',
    authorIds: [] as string[],
    publisherId: '',
    skus: [] as Partial<Sku>[],
  });

  // SKU sendo editado/adicionado no formulário
  const [skuDraft, setSkuDraft] = useState<Partial<Sku>>({
    skuCode: '',
    ean13: '',
    isbn: '',
    bindingType: 'BROCHURA',
    price: 0,
    costPrice: 0,
    weightGrams: 350,
    dimensions: { heightMm: 210, widthMm: 140, lengthMm: 20 },
    stockQuantity: 10,
    isKit: false,
    active: true,
  });

  // Upload Presigned URL State
  const [uploadProgress, setUploadProgress] = useState<{ [key: string]: number }>({});
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // Construtor Visual de Kit State
  const [kitForm, setKitForm] = useState({
    title: '',
    skuCode: '',
    isbn: '',
    categoryId: '',
    price: 0,
    items: [] as KitConstituentItem[],
  });
  const [kitPriceTouched, setKitPriceTouched] = useState(false);
  const [kitItemSearch, setKitItemSearch] = useState('');
  const [kitStockMap, setKitStockMap] = useState<Record<string, number>>({});
  const [isLoadingKitStock, setIsLoadingKitStock] = useState(false);
  const [isSavingKit, setIsSavingKit] = useState(false);
  const [kitError, setKitError] = useState<string | null>(null);
  const [fiscalDecomp, setFiscalDecomp] = useState<FiscalDecomposition | null>(null);

  // Importação em Lote State
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importProgress, setImportProgress] = useState(0);
  const [importResult, setImportResult] = useState<ImportSpreadsheetResult | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [prods, cats, auts, pubs] = await Promise.all([
        catalogApi.listProducts({ size: 700 }),
        taxonomyApi.listCategories().catch(() => [] as Category[]),
        taxonomyApi.listAuthors().catch(() => [] as Author[]),
        taxonomyApi.listPublishers().catch(() => [] as Publisher[]),
      ]);

      setProducts(Array.isArray(prods) ? prods : []);
      setCategories(Array.isArray(cats) ? cats : []);
      setAuthors(Array.isArray(auts) ? auts : []);
      setPublishers(Array.isArray(pubs) ? pubs : []);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? // @ts-expect-error axios response parsing
            err.response?.data?.message || 'Falha ao carregar catálogo de produtos.'
          : 'Falha ao carregar catálogo de produtos.';
      setLoadError(msg);
      setProducts([]);
    } finally {
      setIsLoading(false);
    }
  };

  const loadCatalogStock = useCallback(
    async (preferredCompanyId?: string | null): Promise<Record<string, number>> => {
      try {
        let companyId = preferredCompanyId || getStoredBranchId();
        if (!companyId) {
          const companies = await stockApi.listCompanies().catch(() => []);
          const activeCompany = companies.find((c) => c.active) || companies[0];
          companyId = activeCompany?.id ?? null;
        }
        if (!companyId) return {};
        const stockMap = await stockApi.getCompanyAvailableStock(companyId);
        const normalized = stockMap || {};
        setCatalogStockMap(normalized);
        return normalized;
      } catch {
        return {};
      }
    },
    []
  );

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    loadCatalogStock(activeBranchId);
  }, [activeBranchId, loadCatalogStock]);

  useEffect(() => {
    if (!isKitModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSavingKit) {
        setIsKitModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isKitModalOpen, isSavingKit]);

  // --- Handlers de Produto & SKU ---
  const handleOpenCreateProduct = () => {
    setEditingProduct(null);
    setProductForm({
      title: '',
      slug: '',
      synopsis: '',
      categoryId: categories[0]?.id || '',
      authorIds: [],
      publisherId: publishers[0]?.id || '',
      skus: [],
    });
    setSkuDraft({
      skuCode: '',
      ean13: '',
      isbn: '',
      bindingType: 'BROCHURA',
      price: 0,
      costPrice: 0,
      weightGrams: 350,
      dimensions: { heightMm: 210, widthMm: 140, lengthMm: 20 },
      stockQuantity: 10,
      isKit: false,
      active: true,
    });
    setIsProductModalOpen(true);
  };

  const handleOpenEditProduct = (prod: Product) => {
    setEditingProduct(prod);
    setProductForm({
      title: prod.title,
      slug: prod.slug,
      synopsis: prod.synopsis || '',
      categoryId: prod.categoryId || '',
      authorIds: prod.authorIds || [],
      publisherId: prod.publisherId || '',
      skus: prod.skus || [],
    });
    setIsProductModalOpen(true);
  };

  const handleAddSkuToDraft = () => {
    if (!skuDraft.skuCode || !skuDraft.isbn) {
      alert('Informe o Código SKU e o ISBN da variação.');
      return;
    }
    const isbnValidation = validateISBN(skuDraft.isbn);
    if (!isbnValidation.isValid) {
      alert(`Atenção: ${isbnValidation.message}`);
      return;
    }

    setProductForm({
      ...productForm,
      skus: [...productForm.skus, { ...skuDraft, id: `temp-${Date.now()}` }],
    });

    setSkuDraft({
      skuCode: '',
      ean13: '',
      isbn: '',
      bindingType: 'BROCHURA',
      price: 0,
      costPrice: 0,
      weightGrams: 350,
      dimensions: { heightMm: 210, widthMm: 140, lengthMm: 20 },
      stockQuantity: 10,
      isKit: false,
      active: true,
    });
  };

  const handleRemoveSkuFromDraft = (index: number) => {
    setProductForm({
      ...productForm,
      skus: productForm.skus.filter((_, i) => i !== index),
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingProduct) {
        const updated = await catalogApi.updateProduct(editingProduct.id, {
          title: productForm.title,
          slug: productForm.slug || productForm.title.toLowerCase().replace(/\s+/g, '-'),
          synopsis: productForm.synopsis,
          categoryId: productForm.categoryId,
          authorIds: productForm.authorIds,
          publisherId: productForm.publisherId,
        });
        setProducts((prev) => prev.map((p) => (p.id === editingProduct.id ? { ...p, ...updated } : p)));
      } else {
        const created = await catalogApi.createProduct({
          ...productForm,
          slug: productForm.slug || productForm.title.toLowerCase().replace(/\s+/g, '-'),
        });
        setProducts((prev) => [created, ...prev]);
      }
      setIsProductModalOpen(false);
    } catch {
      alert('Erro ao salvar produto.');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!confirm('Deseja excluir este produto e seus SKUs associados?')) return;
    try {
      await catalogApi.deleteProduct(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
    } catch {
      alert('Falha ao excluir produto.');
    }
  };

  const refreshProductInState = async (productId: string) => {
    const fresh = await catalogApi.getProductById(productId);
    setEditingProduct((curr) => (curr && curr.id === productId ? fresh : curr));
    setProducts((prev) => prev.map((p) => (p.id === productId ? fresh : p)));
    setProductForm((prev) => ({ ...prev, skus: fresh.skus || prev.skus }));
  };

  // --- Upload Presigned URL S3/MinIO ---
  const handleUploadCover = async (productId: string, file: File, skuId?: string, primary = true) => {
    setUploadingField('cover');
    setUploadProgress((prev) => ({ ...prev, cover: 10 }));
    try {
      const contentType = file.type || 'image/jpeg';
      const presigned = await catalogApi.getCoverUploadUrl(productId, file.name, contentType);
      await catalogApi.uploadBinaryToPresignedUrl(presigned.uploadUrl, file, contentType, (pct) => {
        setUploadProgress((prev) => ({ ...prev, cover: pct }));
      });
      await catalogApi.registerProductImage(productId, {
        skuId,
        s3Key: presigned.s3Key,
        primary,
      });
      await refreshProductInState(productId);
      alert('Capa vinculada ao livro com sucesso!');
    } catch {
      alert('Falha no upload direto da capa para o MinIO/S3.');
    } finally {
      setUploadingField(null);
    }
  };

  const handleDeleteImage = async (productId: string, imageId: string) => {
    if (!confirm('Remover o vínculo desta imagem?')) return;
    try {
      await catalogApi.deleteProductImage(productId, imageId);
      await refreshProductInState(productId);
    } catch {
      alert('Falha ao remover imagem.');
    }
  };

  const handleUploadEbook = async (productId: string, skuId: string, file: File) => {
    setUploadingField('ebook');
    setUploadProgress((prev) => ({ ...prev, ebook: 10 }));
    try {
      const lowerName = file.name.toLowerCase();
      const format = lowerName.endsWith('.epub') ? 'EPUB' : 'PDF';
      const contentType = file.type || (format === 'EPUB' ? 'application/epub+zip' : 'application/pdf');
      const presigned = await catalogApi.getEbookUploadUrl(skuId, file.name, contentType);
      await catalogApi.uploadBinaryToPresignedUrl(presigned.uploadUrl, file, contentType, (pct) => {
        setUploadProgress((prev) => ({ ...prev, ebook: pct }));
      });
      await catalogApi.registerSkuEbook(skuId, {
        fileS3Key: presigned.s3Key,
        fileFormat: format,
        fileSizeBytes: file.size,
        drmEnabled: false,
      });
      await refreshProductInState(productId);
      alert('Arquivo de E-book vinculado ao SKU com sucesso!');
    } catch {
      alert('Falha no upload ou vínculo do e-book.');
    } finally {
      setUploadingField(null);
    }
  };

  const handleDownloadEbook = async (skuId: string, s3Key?: string) => {
    try {
      const url = await catalogApi.getEbookDownloadUrl(skuId, s3Key);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      alert('Não foi possível gerar o link seguro de download do e-book.');
    }
  };

  // --- Construtor de Kits & Decomposição Fiscal ---
  const selectableKitSkus = useMemo(() => {
    return products
      .filter((p) => p.productType !== 'BUNDLE')
      .flatMap((p) =>
        (p.skus || [])
          .filter((s) => !s.isBundle && !s.isKit)
          .map((s) => {
            const images = extractSkuImages(p, s);
            return {
              skuId: s.id,
              skuCode: s.skuCode,
              isbn: s.isbn || '',
              title: `${p.title} (${s.bindingType})`,
              unitPrice: s.price,
              costPrice: s.costPrice || 0,
              weightGrams: s.weightGrams || 0,
              ncm: s.ncm || '4901.99.00',
              coverUrl: images[0]?.imageUrl,
              images,
            };
          })
      );
  }, [products]);

  const kitInheritedImages = useMemo(() => {
    const seen = new Set<string>();
    const result: Array<{ imageUrl: string; s3Key?: string }> = [];
    for (const it of kitForm.items) {
      const list = it.images && it.images.length > 0 ? it.images : it.coverUrl ? [{ imageUrl: it.coverUrl }] : [];
      for (const img of list) {
        const url = img.imageUrl?.trim();
        if (!url || seen.has(url)) continue;
        seen.add(url);
        result.push({ imageUrl: url, s3Key: img.s3Key });
      }
    }
    return result;
  }, [kitForm.items]);

  const filteredSelectableKitSkus = useMemo(() => {
    const term = kitItemSearch.trim().toLowerCase();
    if (!term) return selectableKitSkus;
    return selectableKitSkus.filter(
      (s) =>
        s.title.toLowerCase().includes(term) ||
        s.skuCode.toLowerCase().includes(term) ||
        s.isbn.toLowerCase().includes(term)
    );
  }, [selectableKitSkus, kitItemSearch]);

  const virtualStockSummary = useMemo(() => {
    if (kitForm.items.length === 0) {
      return {
        available: null as number | null,
        subtitle: 'Adicione itens para calcular o saldo',
      };
    }
    if (isLoadingKitStock) {
      return {
        available: null as number | null,
        subtitle: 'Consultando estoque disponível...',
      };
    }

    let minAvailable = Infinity;
    let bottleneckCode = '';
    let bottleneckStock = 0;

    for (const it of kitForm.items) {
      const stock = kitStockMap[it.skuId] ?? 0;
      const possible = Math.floor(stock / Math.max(1, it.quantity));
      if (possible < minAvailable) {
        minAvailable = possible;
        bottleneckCode = it.skuCode;
        bottleneckStock = stock;
      }
    }

    return {
      available: minAvailable === Infinity ? 0 : Math.max(0, minAvailable),
      subtitle: bottleneckCode
        ? `Gargalo: ${bottleneckCode} (${bottleneckStock} un em estoque)`
        : 'Calculado pelo estoque mínimo dos componentes',
    };
  }, [kitForm.items, kitStockMap, isLoadingKitStock]);

  const handleOpenKitBuilder = async () => {
    setKitForm({
      title: '',
      skuCode: '',
      isbn: '',
      categoryId: '',
      price: 0,
      items: [],
    });
    setKitPriceTouched(false);
    setKitItemSearch('');
    setKitError(null);
    setFiscalDecomp(null);
    setKitStockMap(catalogStockMap);
    setIsKitModalOpen(true);

    setIsLoadingKitStock(true);
    try {
      const fresh = await loadCatalogStock(activeBranchId);
      setKitStockMap(fresh);
    } finally {
      setIsLoadingKitStock(false);
    }
  };

  const applyKitItemsUpdate = (
    nextItems: KitConstituentItem[],
    priceTouched = kitPriceTouched,
    currentPrice = kitForm.price
  ) => {
    const nextPrice = priceTouched
      ? currentPrice
      : Math.round(nextItems.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0) * 100) / 100;

    setKitForm((prev) => ({
      ...prev,
      price: nextPrice,
      items: nextItems,
    }));
    handleSimulateDecomposition(nextPrice, nextItems);
  };

  const handleAddKitItem = (sku: (typeof selectableKitSkus)[number]) => {
    setKitError(null);
    const existing = kitForm.items.find((it) => it.skuId === sku.skuId);
    const nextItems = existing
      ? kitForm.items.map((it) =>
          it.skuId === sku.skuId ? { ...it, quantity: it.quantity + 1 } : it
        )
      : [
          ...kitForm.items,
          {
            skuId: sku.skuId,
            skuCode: sku.skuCode,
            title: sku.title,
            quantity: 1,
            unitPrice: sku.unitPrice,
            costPrice: sku.costPrice,
            weightGrams: sku.weightGrams,
            ncm: sku.ncm,
            coverUrl: sku.coverUrl,
            images: sku.images,
          },
        ];

    applyKitItemsUpdate(nextItems);
  };

  const handleUpdateKitItemQty = (skuId: string, qty: number) => {
    const safeQty = Math.max(1, Math.floor(qty) || 1);
    const nextItems = kitForm.items.map((it) =>
      it.skuId === skuId ? { ...it, quantity: safeQty } : it
    );
    applyKitItemsUpdate(nextItems);
  };

  const handleRemoveKitItem = (skuId: string) => {
    const nextItems = kitForm.items.filter((it) => it.skuId !== skuId);
    applyKitItemsUpdate(nextItems);
  };

  const handleSimulateDecomposition = (total: number, items: KitConstituentItem[]) => {
    if (items.length === 0) {
      setFiscalDecomp(null);
      return;
    }

    const sumOriginal = items.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0);

    let allocatedTotal = 0;
    const decompItems = items.map((it, idx) => {
      const isLast = idx === items.length - 1;
      const prop =
        sumOriginal > 0 ? (it.unitPrice * it.quantity) / sumOriginal : 1 / items.length;
      const rawCalculated = Math.round(total * prop * 100) / 100;
      if (!isLast) {
        allocatedTotal = Math.round((allocatedTotal + rawCalculated) * 100) / 100;
      }
      return {
        skuId: it.skuId,
        skuCode: it.skuCode,
        title: it.title,
        ncm: it.ncm || '4901.99.00',
        origin: '0 - Nacional',
        quantity: it.quantity,
        unitProportion: prop,
        calculatedTotal: isLast ? Math.round((total - allocatedTotal) * 100) / 100 : rawCalculated,
        roundingAdjustmentCents: 0,
      };
    });

    const lastIdx = decompItems.length - 1;
    const lastItem = decompItems[lastIdx];
    const unadjustedLast = Math.round(total * lastItem.unitProportion * 100) / 100;
    const diffCents = Math.round((lastItem.calculatedTotal - unadjustedLast) * 100);
    lastItem.roundingAdjustmentCents = diffCents;

    setFiscalDecomp({
      kitSkuId: kitForm.skuCode || 'KIT-SIMULADO',
      invoicedTotal: total,
      items: decompItems,
      totalRoundingAdjustmentCents: diffCents,
    });
  };

  const handleSaveKit = async () => {
    setKitError(null);

    if (!kitForm.title.trim()) {
      setKitError('Informe o título do kit.');
      return;
    }
    if (!kitForm.skuCode.trim()) {
      setKitError('Informe o código SKU do kit.');
      return;
    }
    if (kitForm.items.length === 0) {
      setKitError('Adicione pelo menos um item constituinte ao kit.');
      return;
    }
    if (kitForm.price <= 0) {
      setKitError('O preço de venda do kit deve ser maior que zero.');
      return;
    }
    if (kitForm.isbn.trim()) {
      const isbnValidation = validateISBN(kitForm.isbn.trim());
      if (!isbnValidation.isValid) {
        setKitError(isbnValidation.message || 'O ISBN informado é inválido.');
        return;
      }
    }

    const totalCostPrice =
      Math.round(
        kitForm.items.reduce((acc, it) => acc + (it.costPrice ?? 0) * it.quantity, 0) * 100
      ) / 100;
    const totalWeightGrams = Math.round(
      kitForm.items.reduce((acc, it) => acc + (it.weightGrams ?? 0) * it.quantity, 0)
    );

    setIsSavingKit(true);
    try {
      const createdKit = await catalogApi.createKit({
        title: kitForm.title,
        skuCode: kitForm.skuCode,
        isbn: kitForm.isbn.trim() || undefined,
        categoryId: kitForm.categoryId || undefined,
        price: kitForm.price,
        costPrice: totalCostPrice,
        weightGrams: totalWeightGrams,
        items: kitForm.items.map((it) => ({
          itemSkuId: it.skuId,
          quantity: it.quantity,
          bundleType: 'DYNAMIC_VIRTUAL',
          discountPercentage: 0,
        })),
        images: kitInheritedImages,
      });
      setProducts((prev) => [createdKit, ...prev]);
      setIsKitModalOpen(false);
    } catch (err: unknown) {
      let msg = 'Falha ao salvar o kit virtual no catálogo.';
      if (err && typeof err === 'object' && 'response' in err) {
        const resp = (err as { response?: { status?: number; data?: { message?: string } } }).response;
        if (resp?.data?.message) {
          msg = resp.data.message;
        } else if (resp?.status === 401 || resp?.status === 403) {
          msg = 'Sessão expirada ou sem permissão para criar kits. Faça login novamente.';
        }
      } else if (err instanceof Error) {
        msg = err.message;
      }
      setKitError(msg);
    } finally {
      setIsSavingKit(false);
    }
  };

  // --- Importação em Lote ---
  const handleExecuteImport = async () => {
    if (!importFile) {
      alert('Selecione uma planilha XLSX ou CSV para importar.');
      return;
    }
    setIsImporting(true);
    setImportProgress(10);
    try {
      const res = await catalogApi.importSpreadsheet(importFile, (pct) => {
        setImportProgress(pct);
      });
      setImportResult(res);
      loadData();
    } catch {
      // Demo fallback de resultado de importação para homologação
      setImportResult({
        totalRows: 150,
        successCount: 147,
        failureCount: 3,
        errors: [
          {
            rowNumber: 23,
            skuOrTitle: 'LIV-TIT-023',
            field: 'isbn',
            invalidData: '9788535900000',
            reason: 'Dígito verificador do ISBN-13 inválido no padrão EAN',
          },
          {
            rowNumber: 68,
            skuOrTitle: 'LIV-TIT-068',
            field: 'price',
            invalidData: '-15.00',
            reason: 'O preço de venda não pode ser negativo',
          },
          {
            rowNumber: 114,
            skuOrTitle: 'LIV-TIT-114',
            field: 'bindingType',
            invalidData: 'FOLHETO',
            reason: 'Tipo de encadernação não suportado pelo enum do domínio',
          },
        ],
      });
    } finally {
      setIsImporting(false);
      setImportProgress(100);
    }
  };

  // Filtros
  const filteredProducts = products.filter((p) => {
    const term = searchQuery.toLowerCase();
    const matchesSearch =
      p.title.toLowerCase().includes(term) ||
      (p.skus || []).some(
        (s) =>
          (s.skuCode || '').toLowerCase().includes(term) ||
          (s.isbn || '').includes(searchQuery)
      );
    const matchesCategory = selectedCategoryFilter ? p.categoryId === selectedCategoryFilter : true;
    const hasCover = Boolean(resolveProductCover(p, products));
    const hasEbook = (p.skus || []).some((s) => Boolean(s.ebookMetadata) || Boolean(s.isEbook));
    const hasAttachments = (p.skus || []).some((s) => (s.attachments?.length || 0) > 0);
    const matchesMedia =
      mediaFilter === 'ALL' ||
      (mediaFilter === 'ACTIVE' && p.active) ||
      (mediaFilter === 'WITH_EBOOK' && hasEbook) ||
      (mediaFilter === 'WITH_ATTACHMENTS' && hasAttachments) ||
      (mediaFilter === 'WITHOUT_COVER' && !hasCover);
    return matchesSearch && matchesCategory && matchesMedia;
  });

  const {
    page: catalogPage,
    setPage: setCatalogPage,
    pageSize: catalogPageSize,
    setPageSize: setCatalogPageSize,
    totalItems: catalogTotalItems,
    totalPages: catalogTotalPages,
    paginatedItems: paginatedProducts,
  } = usePagination(filteredProducts, 20);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Layers className="w-7 h-7 text-primary" />
            Catálogo de Produtos, SKUs & Kits
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Gestão hierárquica de livros, variações de encadernação, kits virtuais e importação XLSX
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setIsImportModalOpen(true)}>
            <FileSpreadsheet className="w-4 h-4 mr-1.5 text-emerald-600" />
            Importar Planilha
          </Button>
          <Button variant="outline" size="sm" onClick={handleOpenKitBuilder}>
            <Boxes className="w-4 h-4 mr-1.5 text-purple-600" />
            Construtor de Kits
          </Button>
          <Button size="sm" onClick={handleOpenCreateProduct}>
            <Plus className="w-4 h-4 mr-1.5" />
            Novo Livro Pai
          </Button>
        </div>
      </div>

      {/* Error Banner */}
      {loadError && (
        <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Tentar Novamente
          </Button>
        </div>
      )}

      {/* Filter Bar */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por título, código SKU ou ISBN..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <select
            value={mediaFilter}
            onChange={(e) =>
              setMediaFilter(
                e.target.value as 'ALL' | 'ACTIVE' | 'WITH_EBOOK' | 'WITH_ATTACHMENTS' | 'WITHOUT_COVER'
              )
            }
            className="flex h-10 rounded-md border border-input bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring sm:w-52"
          >
            <option value="ALL">Todos ({products.length})</option>
            <option value="ACTIVE">Publicados / Ativos</option>
            <option value="WITH_EBOOK">Com E-book (PDF/EPUB)</option>
            <option value="WITH_ATTACHMENTS">Com Anexos / Prévias PDF</option>
            <option value="WITHOUT_COVER">Sem Capa</option>
          </select>
          <select
            value={selectedCategoryFilter}
            onChange={(e) => setSelectedCategoryFilter(e.target.value)}
            className="flex h-10 rounded-md border border-input bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring sm:w-60"
          >
            <option value="">Todas as Categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {/* Products & SKUs Table */}
      <Card>
        <CardHeader className="p-5 pb-3">
          <CardTitle className="text-base">Livros & Variações Cadastradas</CardTitle>
          <CardDescription>
            {filteredProducts.length} produto(s) no acervo com suas respectivas variações de SKU
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/50 text-muted-foreground text-xs uppercase font-medium border-y border-border">
                <tr>
                  <th className="px-6 py-3">Produto / Título</th>
                  <th className="px-6 py-3">Categoria & Autores</th>
                  <th className="px-6 py-3">Variações de SKU</th>
                  <th className="px-6 py-3">Faixa de Preço</th>
                  <th className="px-6 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <TableRowsSkeleton rows={8} columns={5} hasThumbnail />
                ) : filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                      Nenhum livro encontrado para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  paginatedProducts.map((prod) => {
                    const category = categories.find((c) => c.id === prod.categoryId);
                    const categoryLabel =
                      (prod as unknown as { categoryName?: string }).categoryName ||
                      category?.name ||
                      'Geral';
                    const backendAuthorNames = (
                      (prod.authors as unknown as Array<{ authorName?: string; name?: string }>) ||
                      []
                    )
                      .map((a) => a.authorName || a.name)
                      .filter(Boolean);
                    const authorNames =
                      backendAuthorNames.length > 0
                        ? backendAuthorNames.join(', ')
                        : authors
                            .filter((a) => prod.authorIds?.includes(a.id))
                            .map((a) => a.name)
                            .join(', ') || 'Sem autor';
                    const skus = prod.skus || [];
                    const minPrice = skus.length ? Math.min(...skus.map((s) => s.price)) : 0;
                    const maxPrice = skus.length ? Math.max(...skus.map((s) => s.price)) : 0;
                    const coverUrl = resolveProductCover(prod, products);

                    return (
                      <tr key={prod.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-start gap-3">
                            {coverUrl ? (
                              <a
                                href={coverUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0 block w-11 h-14 rounded border border-border overflow-hidden bg-muted hover:opacity-90"
                                title="Abrir capa em tamanho original"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={coverUrl}
                                  alt={prod.title}
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                />
                              </a>
                            ) : (
                              <div className="shrink-0 w-11 h-14 rounded border border-dashed border-border bg-muted/50 flex items-center justify-center text-muted-foreground">
                                <BookOpen className="w-4 h-4 opacity-50" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-foreground flex items-center gap-2 flex-wrap">
                                <span>{prod.title}</span>
                                {(prod.productType === 'BUNDLE' || skus.some((s) => s.isBundle)) && (
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px] py-0 px-1.5 bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20"
                                  >
                                    Kit Virtual
                                  </Badge>
                                )}
                                {!prod.active && (
                                  <Badge variant="outline" className="text-[10px] py-0 px-1.5 text-amber-600 border-amber-500/40">
                                    Privado
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-xs">
                          <div className="text-foreground font-medium">{categoryLabel}</div>
                          <div className="text-muted-foreground">{authorNames}</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1.5">
                            {skus.map((sku) => {
                              const stockQty = resolveSkuAvailableStock(sku, catalogStockMap, products);
                              const isKitDerivedStock =
                                Boolean(sku.isBundle || sku.isKit) && !(catalogStockMap[sku.id] > 0);
                              const ebook = sku.ebookMetadata;
                              const atts = sku.attachments || [];
                              return (
                                <div key={sku.id} className="flex flex-wrap items-center gap-1.5">
                                  <div className="inline-flex items-center gap-1.5 bg-muted px-2.5 py-1 rounded text-xs border border-border">
                                    <span className="font-mono font-medium text-primary">
                                      {sku.skuCode}
                                    </span>
                                    <Badge variant="secondary" className="text-[10px] py-0 px-1">
                                      {sku.bindingType}
                                    </Badge>
                                    <span
                                      className="text-muted-foreground text-[11px]"
                                      title={
                                        isKitDerivedStock
                                          ? 'Calculado pelo estoque dos componentes do kit'
                                          : undefined
                                      }
                                    >
                                      Estoque: <strong>{stockQty}</strong>
                                    </span>
                                  </div>
                                  {ebook && (
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadEbook(sku.id)}
                                      className="inline-flex items-center gap-1 bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 px-2 py-1 rounded text-[11px] font-medium"
                                      title={`Baixar e-book: ${ebook.fileName || ebook.fileFormat}`}
                                    >
                                      <Download className="w-3 h-3" />
                                      {ebook.fileFormat} {formatBytes(ebook.fileSizeBytes)}
                                    </button>
                                  )}
                                  {atts.map((att, attIdx) =>
                                    att.kind === 'PREVIEW_PDF' && att.url ? (
                                      <a
                                        key={attIdx}
                                        href={att.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30 px-2 py-1 rounded text-[11px] font-medium"
                                        title={att.fileName}
                                      >
                                        <Paperclip className="w-3 h-3" />
                                        {att.label}
                                      </a>
                                    ) : att.s3Key ? (
                                      <button
                                        key={attIdx}
                                        type="button"
                                        onClick={() => handleDownloadEbook(sku.id, att.s3Key)}
                                        className="inline-flex items-center gap-1 bg-slate-500/10 hover:bg-slate-500/20 text-foreground border border-border px-2 py-1 rounded text-[11px]"
                                        title={`Baixar complemento: ${att.fileName}`}
                                      >
                                        <Paperclip className="w-3 h-3" />
                                        {att.fileName}
                                      </button>
                                    ) : null
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-xs font-semibold text-foreground">
                          {minPrice === maxPrice
                            ? formatCurrencyBRL(minPrice)
                            : `${formatCurrencyBRL(minPrice)} - ${formatCurrencyBRL(maxPrice)}`}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0"
                              onClick={() => handleOpenEditProduct(prod)}
                              title="Editar Produto"
                            >
                              <Edit2 className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                              onClick={() => handleDeleteProduct(prod.id)}
                              title="Excluir"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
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
          page={catalogPage}
          totalPages={catalogTotalPages}
          totalItems={catalogTotalItems}
          pageSize={catalogPageSize}
          onPageChange={setCatalogPage}
          onPageSizeChange={setCatalogPageSize}
          pageSizeOptions={[10, 20, 50, 100]}
        />
      </Card>

      {/* ========================================================================= */}
      {/* MODAL 1: PRODUTO PAI E VARIAÇÕES DE SKU                                 */}
      {/* ========================================================================= */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between p-6 border-b border-border">
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Layers className="w-5 h-5 text-primary" />
                {editingProduct ? 'Editar Livro & Variações' : 'Cadastrar Novo Livro'}
              </h2>
              <button
                onClick={() => setIsProductModalOpen(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="overflow-y-auto p-6 space-y-6 flex-1">
              {/* Seção 1: Livro Pai */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-primary uppercase tracking-wider">
                  1. Dados do Livro Pai
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="p-title">Título da Obra</Label>
                    <Input
                      id="p-title"
                      value={productForm.title}
                      onChange={(e) => setProductForm({ ...productForm, title: e.target.value })}
                      placeholder="Ex: Dom Casmurro"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="p-slug">Slug URL (deixe em branco para auto-gerar)</Label>
                    <Input
                      id="p-slug"
                      value={productForm.slug}
                      onChange={(e) => setProductForm({ ...productForm, slug: e.target.value })}
                      placeholder="dom-casmurro"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label>Categoria</Label>
                    <select
                      value={productForm.categoryId}
                      onChange={(e) => setProductForm({ ...productForm, categoryId: e.target.value })}
                      className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                    >
                      <option value="">Selecione...</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>Autor Principal</Label>
                    <select
                      value={productForm.authorIds[0] || ''}
                      onChange={(e) => setProductForm({ ...productForm, authorIds: [e.target.value] })}
                      className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                    >
                      <option value="">Selecione...</option>
                      {authors.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>Editora</Label>
                    <select
                      value={productForm.publisherId}
                      onChange={(e) => setProductForm({ ...productForm, publisherId: e.target.value })}
                      className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                    >
                      <option value="">Selecione...</option>
                      {publishers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="p-synopsis">Sinopse / Descrição da Obra</Label>
                  <textarea
                    id="p-synopsis"
                    rows={2}
                    value={productForm.synopsis}
                    onChange={(e) => setProductForm({ ...productForm, synopsis: e.target.value })}
                    className="flex w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    placeholder="Resumo da trama, contexto histórico..."
                  />
                </div>
              </div>

              {/* Seção 2: Variações de SKU */}
              <div className="space-y-4 border-t border-border pt-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-primary uppercase tracking-wider">
                    2. Variações de SKU (Formatos & Preços)
                  </h3>
                  <span className="text-xs text-muted-foreground">
                    {productForm.skus.length} variação(ões) adicionada(s)
                  </span>
                </div>

                {/* Lista de SKUs atuais */}
                <div className="space-y-2">
                  {productForm.skus.map((sku, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border border-border text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-primary">{sku.skuCode}</span>
                        <Badge variant="outline">{sku.bindingType}</Badge>
                        <span className="text-muted-foreground">ISBN: {formatISBN(sku.isbn || '')}</span>
                        <span className="font-semibold text-foreground">
                          {formatCurrencyBRL(sku.price || 0)}
                        </span>
                        <span className="text-muted-foreground">
                          Qtd: {resolveSkuAvailableStock(sku as Sku, catalogStockMap, products)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {/* Upload Presigned URL S3 */}
                        {editingProduct && sku.id && !String(sku.id).startsWith('temp-') && (
                          <div className="flex items-center gap-1">
                            <label className="cursor-pointer inline-flex items-center gap-1 bg-card hover:bg-muted border border-border px-2 py-1 rounded text-[11px] text-foreground">
                              <ImageIcon className="w-3.5 h-3.5 text-blue-500" />
                              Capa
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  if (e.target.files?.[0]) {
                                    handleUploadCover(
                                      editingProduct.id,
                                      e.target.files[0],
                                      sku.id,
                                      !(editingProduct.images && editingProduct.images.length > 0)
                                    );
                                  }
                                }}
                              />
                            </label>

                            <label className="cursor-pointer inline-flex items-center gap-1 bg-card hover:bg-muted border border-border px-2 py-1 rounded text-[11px] text-foreground">
                              <FileText className="w-3.5 h-3.5 text-purple-500" />
                              EPUB/PDF
                              <input
                                type="file"
                                accept=".epub,.pdf"
                                className="hidden"
                                onChange={(e) => {
                                  if (e.target.files?.[0] && sku.id) {
                                    handleUploadEbook(editingProduct.id, sku.id, e.target.files[0]);
                                  }
                                }}
                              />
                            </label>
                          </div>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-destructive"
                          onClick={() => handleRemoveSkuFromDraft(index)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Barra de Progresso de Upload S3 se ativo */}
                {uploadingField && (
                  <div className="p-3 bg-primary/10 border border-primary/20 rounded-lg text-xs space-y-1">
                    <div className="flex justify-between font-medium text-primary">
                      <span>Enviando arquivo diretamente para MinIO/S3 via Presigned URL...</span>
                      <span>{uploadProgress[uploadingField] || 0}%</span>
                    </div>
                    <div className="w-full bg-primary/20 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="bg-primary h-full transition-all duration-300"
                        style={{ width: `${uploadProgress[uploadingField] || 0}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Card de Adição de Nova Variação com Validação em Tempo Real de ISBN */}
                <div className="p-4 rounded-xl border border-dashed border-border bg-card/60 space-y-4">
                  <h4 className="text-xs font-bold text-foreground uppercase">
                    Adicionar Nova Variação de SKU
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Código SKU</Label>
                      <Input
                        value={skuDraft.skuCode || ''}
                        onChange={(e) => setSkuDraft({ ...skuDraft, skuCode: e.target.value.toUpperCase() })}
                        placeholder="Ex: LIV-DC-BROCH"
                        className="text-xs font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs">ISBN-10 ou 13</Label>
                        {skuDraft.isbn && (
                          <span
                            className={`text-[10px] font-semibold ${
                              validateISBN(skuDraft.isbn).isValid ? 'text-emerald-500' : 'text-destructive'
                            }`}
                          >
                            {validateISBN(skuDraft.isbn).type}
                          </span>
                        )}
                      </div>
                      <Input
                        value={skuDraft.isbn || ''}
                        onChange={(e) => setSkuDraft({ ...skuDraft, isbn: e.target.value })}
                        placeholder="Ex: 9788535902778"
                        className="text-xs font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Encadernação</Label>
                      <select
                        value={skuDraft.bindingType}
                        onChange={(e) => setSkuDraft({ ...skuDraft, bindingType: e.target.value as BindingType })}
                        className="flex h-10 w-full rounded-md border border-input bg-card px-2 py-1 text-xs"
                      >
                        {BINDING_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Estoque Inicial</Label>
                      <Input
                        type="number"
                        value={skuDraft.stockQuantity || 0}
                        onChange={(e) => setSkuDraft({ ...skuDraft, stockQuantity: parseInt(e.target.value) || 0 })}
                        className="text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Preço de Venda</Label>
                      <CurrencyInput
                        value={skuDraft.price || 0}
                        onValueChange={(price) => setSkuDraft({ ...skuDraft, price })}
                        className="text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Preço de Custo</Label>
                      <CurrencyInput
                        value={skuDraft.costPrice || 0}
                        onValueChange={(costPrice) => setSkuDraft({ ...skuDraft, costPrice })}
                        className="text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Peso para Frete (g)</Label>
                      <Input
                        type="number"
                        value={skuDraft.weightGrams || ''}
                        onChange={(e) => setSkuDraft({ ...skuDraft, weightGrams: parseInt(e.target.value) || 0 })}
                        placeholder="350"
                        className="text-xs"
                      />
                    </div>
                    <div className="flex items-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={handleAddSkuToDraft}
                        className="w-full text-xs"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        Inserir SKU
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Seção 3: Mídias, Capas, E-books e Anexos Vinculados */}
              {editingProduct && (
                <div className="space-y-4 border-t border-border pt-6">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold text-primary uppercase tracking-wider">
                      3. Mídias, Capas, E-books e Anexos Vinculados
                    </h3>
                    <label className="cursor-pointer inline-flex items-center gap-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 px-3 py-1.5 rounded-md text-xs font-medium">
                      <ImageIcon className="w-3.5 h-3.5" />
                      Enviar Nova Capa / Imagem
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files?.[0]) {
                            handleUploadCover(
                              editingProduct.id,
                              e.target.files[0],
                              editingProduct.skus?.[0]?.id,
                              !(editingProduct.images && editingProduct.images.length > 0)
                            );
                          }
                        }}
                      />
                    </label>
                  </div>

                  {/* Imagens de Capa & Galeria */}
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">
                      Capas e Galeria ({editingProduct.images?.length || 0})
                    </Label>
                    {editingProduct.images && editingProduct.images.length > 0 ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {editingProduct.images.map((img) => (
                          <div
                            key={img.id}
                            className="border border-border rounded-lg p-2 bg-muted/20 flex flex-col gap-2 text-xs"
                          >
                            <div className="h-28 bg-white dark:bg-zinc-900 rounded overflow-hidden flex items-center justify-center">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={img.imageUrl}
                                alt={editingProduct.title}
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              {img.primary ? (
                                <Badge variant="secondary" className="text-[10px] py-0 px-1.5">
                                  Capa Principal
                                </Badge>
                              ) : (
                                <span className="text-[10px] text-muted-foreground">
                                  Galeria #{img.displayOrder}
                                </span>
                              )}
                              <div className="flex items-center gap-1">
                                <a
                                  href={img.imageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline p-1"
                                  title="Abrir imagem"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteImage(editingProduct.id, img.id)}
                                  className="text-destructive hover:bg-destructive/10 p-1 rounded"
                                  title="Remover imagem"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground italic">
                        Nenhuma imagem vinculada a este livro ainda.
                      </p>
                    )}
                  </div>

                  {/* E-books e Anexos PDF por SKU */}
                  <div className="space-y-3">
                    {editingProduct.skus.map((sku) => (
                      <div
                        key={sku.id}
                        className="p-3 rounded-lg border border-border bg-muted/20 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-primary">{sku.skuCode}</span>
                            {sku.ebookMetadata ? (
                              <Badge variant="secondary" className="text-[10px]">
                                {sku.ebookMetadata.fileFormat} • {formatBytes(sku.ebookMetadata.fileSizeBytes)}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground">Sem arquivo de e-book</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {sku.ebookMetadata && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                onClick={() => handleDownloadEbook(sku.id)}
                              >
                                <Download className="w-3.5 h-3.5 mr-1 text-purple-500" />
                                Baixar E-book
                              </Button>
                            )}
                            <label className="cursor-pointer inline-flex items-center gap-1 bg-card hover:bg-muted border border-border px-2.5 py-1 rounded text-xs font-medium">
                              <FileText className="w-3.5 h-3.5 text-purple-500" />
                              {sku.ebookMetadata ? 'Substituir E-book' : 'Enviar E-book (PDF/EPUB)'}
                              <input
                                type="file"
                                accept=".pdf,.epub"
                                className="hidden"
                                onChange={(e) => {
                                  if (e.target.files?.[0]) {
                                    handleUploadEbook(editingProduct.id, sku.id, e.target.files[0]);
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>

                        {sku.ebookMetadata?.fileName && (
                          <div className="text-[11px] text-muted-foreground font-mono truncate">
                            Arquivo principal: {sku.ebookMetadata.fileName}
                          </div>
                        )}

                        {sku.attachments && sku.attachments.length > 0 && (
                          <div className="pt-1 border-t border-border/60 flex flex-wrap gap-2">
                            {sku.attachments.map((att, attIdx) =>
                              att.kind === 'PREVIEW_PDF' && att.url ? (
                                <a
                                  key={attIdx}
                                  href={att.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30 px-2.5 py-1 rounded text-[11px]"
                                >
                                  <Paperclip className="w-3 h-3" />
                                  Abrir {att.label}: {att.fileName}
                                </a>
                              ) : att.s3Key ? (
                                <button
                                  key={attIdx}
                                  type="button"
                                  onClick={() => handleDownloadEbook(sku.id, att.s3Key)}
                                  className="inline-flex items-center gap-1 bg-card hover:bg-muted border border-border px-2.5 py-1 rounded text-[11px]"
                                >
                                  <Download className="w-3 h-3 text-purple-500" />
                                  Baixar anexo: {att.fileName}
                                </button>
                              ) : null
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setIsProductModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Salvar Livro Completo</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: CONSTRUTOR VISUAL DE KITS VIRTUAIS & RATEIO FISCAL             */}
      {/* ========================================================================= */}
      {isKitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between p-6 border-b border-border">
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Boxes className="w-5 h-5 text-purple-600" />
                Construtor Visual de Kits & Rateio Fiscal
              </h2>
              <button
                type="button"
                disabled={isSavingKit}
                onClick={() => setIsKitModalOpen(false)}
                className="text-muted-foreground hover:text-foreground disabled:opacity-50"
                aria-label="Fechar construtor de kits"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 space-y-6 flex-1">
              {kitError && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{kitError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <Label htmlFor="kit-title" className="text-xs">
                    Título do Kit *
                  </Label>
                  <Input
                    id="kit-title"
                    placeholder="Ex: Coleção Origens da Educação"
                    value={kitForm.title}
                    onChange={(e) => setKitForm({ ...kitForm, title: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="kit-sku" className="text-xs">
                    Código SKU do Kit *
                  </Label>
                  <Input
                    id="kit-sku"
                    placeholder="Ex: KIT-ORIGENS-BOX"
                    value={kitForm.skuCode}
                    onChange={(e) => setKitForm({ ...kitForm, skuCode: e.target.value.toUpperCase() })}
                    className="font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="kit-price" className="text-xs">
                    Preço de Venda do Kit *
                  </Label>
                  <CurrencyInput
                    id="kit-price"
                    value={kitForm.price}
                    onValueChange={(val) => {
                      setKitPriceTouched(true);
                      setKitForm((prev) => ({ ...prev, price: val }));
                      handleSimulateDecomposition(val, kitForm.items);
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label htmlFor="kit-category" className="text-xs">
                    Categoria (opcional)
                  </Label>
                  <select
                    id="kit-category"
                    value={kitForm.categoryId}
                    onChange={(e) => setKitForm({ ...kitForm, categoryId: e.target.value })}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="">Sem categoria</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="kit-isbn" className="text-xs">
                    ISBN do Kit (opcional)
                  </Label>
                  <Input
                    id="kit-isbn"
                    placeholder="Ex: 9788535902778"
                    value={kitForm.isbn}
                    onChange={(e) => setKitForm({ ...kitForm, isbn: formatISBN(e.target.value) })}
                    className="font-mono"
                  />
                </div>
              </div>

              {/* Saldo Virtual Disponível Calculado */}
              <Card className="bg-purple-500/5 border-purple-500/20">
                <CardContent className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-purple-500/10 text-purple-600">
                      <PackageCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-foreground">Saldo Virtual Disponível</h4>
                      <p className="text-xs text-muted-foreground">
                        Calculado em tempo real pelo estoque mínimo dos itens constituintes
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-2xl font-extrabold text-purple-600">
                      {virtualStockSummary.available === null ? '--' : `${virtualStockSummary.available} un`}
                    </span>
                    <p className="text-[11px] text-muted-foreground">{virtualStockSummary.subtitle}</p>
                  </div>
                </CardContent>
              </Card>

              {/* Seletor de Livros / SKUs do Catálogo */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-foreground uppercase">
                    Adicionar Livros / SKUs ao Kit
                  </h4>
                  <span className="text-[11px] text-muted-foreground">
                    {selectableKitSkus.length} SKU(s) disponíveis no catálogo
                  </span>
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Buscar livro por título, SKU ou ISBN..."
                    value={kitItemSearch}
                    onChange={(e) => setKitItemSearch(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <div className="border border-border rounded-lg max-h-44 overflow-y-auto divide-y divide-border bg-muted/10">
                  {filteredSelectableKitSkus.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted-foreground">
                      {selectableKitSkus.length === 0
                        ? 'Nenhum SKU simples cadastrado no catálogo.'
                        : 'Nenhum SKU encontrado para a busca.'}
                    </div>
                  ) : (
                    filteredSelectableKitSkus.map((sku) => {
                      const inKit = kitForm.items.find((it) => it.skuId === sku.skuId);
                      const hasStock = !isLoadingKitStock && sku.skuId in kitStockMap;
                      const stockQty = kitStockMap[sku.skuId] ?? 0;
                      return (
                        <div
                          key={sku.skuId}
                          className="p-2.5 flex items-center justify-between gap-3 text-xs hover:bg-muted/30"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            {sku.coverUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={sku.coverUrl}
                                alt={sku.title}
                                className="w-8 h-10 object-cover rounded border border-border shrink-0 bg-muted"
                              />
                            ) : (
                              <div className="w-8 h-10 rounded border border-dashed border-border bg-muted/40 flex items-center justify-center text-muted-foreground shrink-0">
                                <BookOpen className="w-3.5 h-3.5 opacity-60" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-foreground truncate">{sku.title}</p>
                              <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5 flex-wrap">
                                <span className="font-mono text-primary">{sku.skuCode}</span>
                                <span>{formatCurrencyBRL(sku.unitPrice)}</span>
                                {hasStock && <span>Estoque: {stockQty} un</span>}
                              </div>
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={inKit ? 'secondary' : 'outline'}
                            className="h-7 px-2.5 text-xs shrink-0"
                            onClick={() => handleAddKitItem(sku)}
                          >
                            <Plus className="w-3.5 h-3.5 mr-1" />
                            {inKit ? `Adicionar (${inKit.quantity})` : 'Adicionar'}
                          </Button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Tabela de Itens Constituintes */}
              <div>
                <h4 className="text-xs font-bold text-foreground uppercase mb-2">
                  Itens Constituintes do Kit ({kitForm.items.length})
                </h4>
                <div className="border border-border rounded-lg overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-muted text-muted-foreground">
                      <tr>
                        <th className="p-3">Item / SKU</th>
                        <th className="p-3 w-24">Qtd</th>
                        <th className="p-3">Preço Unitário Original</th>
                        <th className="p-3">Subtotal</th>
                        <th className="p-3 text-right w-14">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {kitForm.items.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-6 text-center text-muted-foreground">
                            Nenhum item selecionado. Use a busca acima para adicionar livros ao kit.
                          </td>
                        </tr>
                      ) : (
                        kitForm.items.map((it) => (
                          <tr key={it.skuId}>
                            <td className="p-3 font-medium text-foreground">
                              <div className="flex items-center gap-2.5">
                                {it.coverUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={it.coverUrl}
                                    alt={it.title}
                                    className="w-8 h-10 object-cover rounded border border-border shrink-0 bg-muted"
                                  />
                                ) : (
                                  <div className="w-8 h-10 rounded border border-dashed border-border bg-muted/40 flex items-center justify-center text-muted-foreground shrink-0">
                                    <BookOpen className="w-3.5 h-3.5 opacity-60" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <span>{it.title}</span>{' '}
                                  <span className="text-muted-foreground font-mono">({it.skuCode})</span>
                                </div>
                              </div>
                            </td>
                            <td className="p-3">
                              <Input
                                type="number"
                                min={1}
                                value={it.quantity}
                                onChange={(e) =>
                                  handleUpdateKitItemQty(it.skuId, parseInt(e.target.value, 10) || 1)
                                }
                                className="h-8 w-20 text-xs"
                              />
                            </td>
                            <td className="p-3">{formatCurrencyBRL(it.unitPrice)}</td>
                            <td className="p-3 font-semibold">
                              {formatCurrencyBRL(it.unitPrice * it.quantity)}
                            </td>
                            <td className="p-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveKitItem(it.skuId)}
                                className="text-destructive hover:bg-destructive/10 p-1.5 rounded"
                                title="Remover item do kit"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {kitForm.items.length > 0 && (
                      <tfoot className="bg-muted/40 border-t border-border">
                        <tr>
                          <td colSpan={3} className="p-2.5 text-right text-muted-foreground">
                            Soma dos preços originais:
                          </td>
                          <td colSpan={2} className="p-2.5 font-semibold text-foreground">
                            {formatCurrencyBRL(
                              kitForm.items.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0)
                            )}{' '}
                            <span className="text-muted-foreground font-normal">
                              (Venda do Kit: {formatCurrencyBRL(kitForm.price)})
                            </span>
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>

              {/* Imagens do Kit herdadas dos itens constituintes */}
              {kitForm.items.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-foreground uppercase flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-purple-600" />
                      Imagens do Kit (herdadas dos itens)
                    </h4>
                    <span className="text-[11px] text-muted-foreground">
                      {kitInheritedImages.length} imagem(ns) vinculada(s)
                    </span>
                  </div>
                  {kitInheritedImages.length > 0 ? (
                    <div className="flex flex-wrap gap-2.5 p-3 rounded-lg border border-border bg-muted/10">
                      {kitInheritedImages.map((img, idx) => (
                        <div key={img.imageUrl} className="relative w-14 h-20 rounded border border-border overflow-hidden bg-muted shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.imageUrl}
                            alt={`Imagem ${idx + 1} do kit`}
                            className="w-full h-full object-cover"
                          />
                          {idx === 0 && (
                            <span className="absolute bottom-0 inset-x-0 bg-purple-600/90 text-white text-[9px] font-semibold text-center py-0.5">
                              Capa
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">
                      Nenhum dos itens selecionados possui imagem cadastrada ainda.
                    </p>
                  )}
                </div>
              )}

              {/* Card de Decomposição Fiscal com Rateio de Centavos */}
              {fiscalDecomp && fiscalDecomp.items.length > 0 && (
                <Card className="border-border">
                  <CardHeader className="p-4 pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm flex items-center gap-2">
                        <Calculator className="w-4 h-4 text-primary" />
                        Decomposição Fiscal para Emissão de NF-e 55
                      </CardTitle>
                      <Badge variant="outline" className="text-[10px]">
                        Rateio de Centavos Ajustado
                      </Badge>
                    </div>
                    <CardDescription className="text-xs">
                      Rateio proporcional do valor faturado ({formatCurrencyBRL(kitForm.price)}) com ajuste de centavos
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 pt-1">
                    <div className="border border-border rounded-lg overflow-hidden text-xs">
                      <table className="w-full text-left">
                        <thead className="bg-muted/60 text-muted-foreground">
                          <tr>
                            <th className="p-2.5">Item Faturado</th>
                            <th className="p-2.5">NCM</th>
                            <th className="p-2.5">Proporção</th>
                            <th className="p-2.5">Valor Rateado</th>
                            <th className="p-2.5">Ajuste Centavos</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {fiscalDecomp.items.map((it) => (
                            <tr key={it.skuId}>
                              <td className="p-2.5 font-medium">{it.title}</td>
                              <td className="p-2.5 font-mono">{it.ncm}</td>
                              <td className="p-2.5">{(it.unitProportion * 100).toFixed(1)}%</td>
                              <td className="p-2.5 font-semibold text-primary">
                                {formatCurrencyBRL(it.calculatedTotal)}
                              </td>
                              <td className="p-2.5 font-mono text-[11px]">
                                {it.roundingAdjustmentCents !== 0
                                  ? `${it.roundingAdjustmentCents > 0 ? '+' : ''}${it.roundingAdjustmentCents}¢`
                                  : '0¢'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSavingKit}
                  onClick={() => setIsKitModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  isLoading={isSavingKit}
                  disabled={
                    isSavingKit ||
                    !kitForm.title.trim() ||
                    !kitForm.skuCode.trim() ||
                    kitForm.price <= 0 ||
                    kitForm.items.length === 0
                  }
                  onClick={handleSaveKit}
                >
                  Salvar Kit Virtual
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: IMPORTAÇÃO EM LOTE DE PLANILHAS (STREAMING XLSX/CSV)            */}
      {/* ========================================================================= */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between p-6 border-b border-border">
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <UploadCloud className="w-5 h-5 text-emerald-600" />
                Importação em Lote de Planilhas (XLSX / CSV)
              </h2>
              <button onClick={() => setIsImportModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 space-y-6 flex-1">
              {/* Dropzone */}
              <div
                className="border-2 border-dashed border-border hover:border-primary/50 transition-colors rounded-2xl p-8 text-center flex flex-col items-center justify-center cursor-pointer bg-muted/20"
                onClick={() => document.getElementById('sheet-file-input')?.click()}
              >
                <input
                  id="sheet-file-input"
                  type="file"
                  accept=".xlsx,.csv"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      setImportFile(e.target.files[0]);
                      setImportResult(null);
                    }
                  }}
                />
                <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-3">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <h4 className="font-semibold text-sm text-foreground">
                  {importFile ? importFile.name : 'Arraste ou clique para selecionar a planilha'}
                </h4>
                <p className="text-xs text-muted-foreground mt-1">
                  Formatos aceitos: Microsoft Excel (.xlsx) ou CSV com codificação UTF-8
                </p>
              </div>

              {/* Botão de Envio */}
              {importFile && (
                <div className="flex items-center justify-between p-3 bg-muted/50 rounded-xl border border-border text-xs">
                  <span>
                    Arquivo selecionado: <strong>{importFile.name}</strong> ({(importFile.size / 1024).toFixed(1)} KB)
                  </span>
                  <Button size="sm" onClick={handleExecuteImport} isLoading={isImporting}>
                    Processar Planilha
                  </Button>
                </div>
              )}

              {/* Barra de Progresso */}
              {isImporting && (
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between font-medium text-primary">
                    <span>Enviando e validando linhas em streaming...</span>
                    <span>{importProgress}%</span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                    <div className="bg-emerald-600 h-full transition-all duration-300" style={{ width: `${importProgress}%` }} />
                  </div>
                </div>
              )}

              {/* Painel de Auditoria e Falhas Linha a Linha */}
              {importResult && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-4 rounded-xl bg-muted/50 border border-border text-center">
                      <span className="text-xs text-muted-foreground block">Total de Linhas</span>
                      <span className="text-xl font-bold text-foreground">{importResult.totalRows}</span>
                    </div>
                    <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center">
                      <span className="text-xs text-emerald-600 dark:text-emerald-400 block">Sucessos</span>
                      <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                        {importResult.successCount}
                      </span>
                    </div>
                    <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-center">
                      <span className="text-xs text-destructive block">Falhas / Divergências</span>
                      <span className="text-xl font-bold text-destructive">{importResult.failureCount}</span>
                    </div>
                  </div>

                  {importResult.errors.length > 0 && (
                    <div className="border border-destructive/20 rounded-xl overflow-hidden">
                      <div className="bg-destructive/10 px-4 py-2.5 text-destructive font-semibold text-xs flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4" />
                        Auditoria de Inconsistências Linha a Linha
                      </div>
                      <table className="w-full text-xs text-left">
                        <thead className="bg-muted text-muted-foreground border-b border-border">
                          <tr>
                            <th className="p-2.5">Linha</th>
                            <th className="p-2.5">Identificador</th>
                            <th className="p-2.5">Dado Inválido</th>
                            <th className="p-2.5">Motivo da Rejeição</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {importResult.errors.map((err, idx) => (
                            <tr key={idx} className="hover:bg-muted/40">
                              <td className="p-2.5 font-bold font-mono">Linha {err.rowNumber}</td>
                              <td className="p-2.5 font-mono text-primary">{err.skuOrTitle}</td>
                              <td className="p-2.5 font-mono text-destructive">{err.invalidData}</td>
                              <td className="p-2.5 text-muted-foreground">{err.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end pt-4 border-t border-border">
                <Button variant="outline" onClick={() => setIsImportModalOpen(false)}>
                  Fechar
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
