'use client';

import React, { useState } from 'react';
import { BookPlus, Eye, Merge, Paperclip } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { catalogApi } from '@/lib/api/catalog';
import { apiErrorMessage } from '@/lib/utils/apiError';
import { ebookFiles, isDigitalSku, skuFormatLabel } from '@/lib/utils/catalogHelpers';
import { validateISBN } from '@/lib/utils/isbn';
import type { Product, Sku } from '@/types/catalog';

interface Props {
  product: Product;
  sku: Sku;
  products: Product[];
  /** Recarrega os livros alterados na tela. */
  onChanged: (...productIds: string[]) => Promise<void>;
}

/** O que os arquivos de uma variação são (e-book, amostra ou material do comprador) e a união de fichas do mesmo livro. */
export function SkuFormatActions({ product, sku, products, onChanged }: Props) {
  const [form, setForm] = useState<'ebook' | 'join' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [price, setPrice] = useState(sku.price);
  const [isbn, setIsbn] = useState('');
  const [targetCode, setTargetCode] = useState('');

  const digital = isDigitalSku(sku);
  const files = ebookFiles(sku);
  const hasEbookVersion = product.skus.some(isDigitalSku);
  const code = targetCode.trim().toUpperCase();
  const target = code
    ? products.find(
        (p) =>
          p.id !== product.id &&
          p.productType !== 'BUNDLE' &&
          p.skus.some((s) => s.skuCode.toUpperCase() === code || s.isbn === code.replace(/-/g, ''))
      )
    : undefined;

  const run = async (action: () => Promise<unknown>, ...changed: string[]) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setForm(null);
      await onChanged(...changed);
    } catch (err) {
      setError(apiErrorMessage(err, 'Não foi possível concluir. Tente de novo.'));
    } finally {
      setBusy(false);
    }
  };

  const createEbook = () => {
    if (isbn && !validateISBN(isbn).isValid) {
      setError(validateISBN(isbn).message || 'ISBN inválido.');
      return;
    }
    run(() => catalogApi.createEbookVersion(sku.id, { price, isbn: isbn || undefined }), product.id);
  };

  const publish = (s3Key: string, name: string) => {
    if (!confirm(`Publicar "${name}" como amostra? Qualquer visitante da loja poderá abrir o arquivo.`)) return;
    run(() => catalogApi.publishSample(sku.id, s3Key), product.id);
  };

  return (
    <div className="space-y-2 pt-2 border-t border-border/60">
      {!digital && files.length > 0 && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-2">
          <p className="text-[11px] text-amber-800 dark:text-amber-300">
            Este livro é impresso e tem {files.length === 1 ? 'um arquivo' : `${files.length} arquivos`}. Hoje a loja
            entrega {files.length === 1 ? 'o arquivo' : 'os arquivos'} como material extra, só para quem compra o impresso.
            {!hasEbookVersion && ' Se for o livro completo, crie a versão e-book.'}
          </p>
          <ul className="space-y-1">
            {files.map((file) => (
              <li key={file.s3Key} className="flex items-center gap-2 text-[11px]">
                <span className="flex-1 min-w-0 truncate font-mono" title={file.name}>
                  {file.name}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 text-[11px]"
                  disabled={busy}
                  onClick={() => publish(file.s3Key, file.name)}
                >
                  <Eye className="w-3 h-3 mr-1" />
                  É amostra ou sumário
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {!digital && sku.ebookMetadata && !hasEbookVersion && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={busy}
            onClick={() => setForm(form === 'ebook' ? null : 'ebook')}
          >
            <BookPlus className="w-3.5 h-3.5 mr-1" />
            Criar versão e-book
          </Button>
        )}
        <label
          className={`inline-flex items-center gap-1 bg-card hover:bg-muted border border-border px-2.5 py-1 rounded text-xs font-medium ${
            busy ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
          }`}
        >
          <Paperclip className="w-3.5 h-3.5 text-blue-500" />
          Enviar amostra ou sumário (PDF)
          <input
            type="file"
            accept=".pdf"
            className="hidden"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) run(() => catalogApi.uploadSample(sku.id, file), product.id);
              e.target.value = '';
            }}
          />
        </label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          disabled={busy}
          onClick={() => setForm(form === 'join' ? null : 'join')}
        >
          <Merge className="w-3.5 h-3.5 mr-1" />
          Juntar a outro livro
        </Button>
      </div>

      {form === 'ebook' && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Preço do e-book</Label>
            <CurrencyInput value={price} onValueChange={setPrice} className="text-xs w-32" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">ISBN do e-book (opcional)</Label>
            <Input value={isbn} onChange={(e) => setIsbn(e.target.value.trim())} className="text-xs font-mono w-44" />
          </div>
          <Button type="button" size="sm" isLoading={busy} onClick={createEbook}>
            Criar e-book
          </Button>
        </div>
      )}

      {form === 'join' && (
        <div className="space-y-2">
          <p className="text-[11px] text-muted-foreground">
            Use quando o impresso e o e-book do mesmo livro foram cadastrados em separado. Esta variação passa para a
            ficha do outro livro com preço, estoque, arquivos e vendas. Se esta ficha ficar sem variações, ela sai de
            venda.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Código ou ISBN do outro livro</Label>
              <Input value={targetCode} onChange={(e) => setTargetCode(e.target.value)} className="text-xs font-mono w-52" />
            </div>
            <Button
              type="button"
              size="sm"
              isLoading={busy}
              disabled={!target}
              onClick={() =>
                target &&
                confirm(`Passar ${sku.skuCode} (${skuFormatLabel(sku)}) para a ficha "${target.title}"?`) &&
                run(() => catalogApi.moveSku(sku.id, target.id), product.id, target.id)
              }
            >
              Juntar
            </Button>
          </div>
          {code && (
            <p className="text-[11px] text-foreground">
              {target ? `Livro encontrado: ${target.title}` : 'Nenhum outro livro com este código ou ISBN.'}
            </p>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
