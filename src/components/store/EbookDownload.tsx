'use client';

import React, { useState } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { catalogApi } from '@/lib/api/catalog';
import { apiErrorMessage } from '@/lib/utils/apiError';
import { ebookFiles } from '@/lib/utils/catalogHelpers';
import type { Sku } from '@/types/catalog';

/** Botão de baixar o livro digital. Livro dividido em vários arquivos abre a lista para baixar cada um. */
export function EbookDownload({ sku, children, ...button }: ButtonProps & { sku: Sku }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const files = ebookFiles(sku);

  const download = async (s3Key?: string) => {
    setError(null);
    try {
      window.location.assign(await catalogApi.getEbookDownloadUrl(sku.id, s3Key));
    } catch (err) {
      setError(apiErrorMessage(err, 'Não foi possível baixar o arquivo. Tente de novo em instantes.'));
    }
  };

  return (
    <div className="space-y-2">
      {files.length > 1 ? (
        <Button {...button} aria-expanded={open} onClick={() => setOpen(!open)}>
          <Download className="w-4 h-4 mr-1.5" />
          {children} ({files.length} arquivos)
          <ChevronDown className={`w-4 h-4 ml-1 transition-transform ${open ? 'rotate-180' : ''}`} />
        </Button>
      ) : (
        <Button {...button} onClick={() => download()}>
          <Download className="w-4 h-4 mr-1.5" />
          {children}
        </Button>
      )}
      {open && files.length > 1 && (
        <ol className="rounded-md border border-border divide-y divide-border text-xs">
          {files.map((file, i) => (
            <li key={file.s3Key}>
              <button
                type="button"
                onClick={() => download(file.s3Key)}
                className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-muted"
              >
                <span className="text-muted-foreground tabular-nums">{i + 1}.</span>
                <span className="flex-1 min-w-0 break-words">{file.name}</span>
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
