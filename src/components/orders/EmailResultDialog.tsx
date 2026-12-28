'use client';

import React, { useState } from 'react';
import type { EmailResult } from '@/types/ecommerce';
import { Button } from '@/components/ui/button';
import { AlertTriangle, CheckCircle2, Copy, Link2, X } from 'lucide-react';

/** Resultado de um e-mail ao cliente. Quando não saiu, mostra o texto para copiar e enviar à mão. */
export function EmailResultDialog({ result, onClose }: { result: EmailResult; onClose: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div
        role="dialog"
        aria-label="Envio ao cliente"
        className="bg-card border border-border w-full max-w-xl rounded-2xl shadow-2xl p-5 space-y-4 max-h-[88vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div
            className={`flex items-start gap-2 text-sm font-semibold ${
              result.sent ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'
            }`}
          >
            {result.sent ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0" />
            )}
            <span>{result.message}</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>
        <div className="text-xs space-y-1">
          <div>
            <span className="text-muted-foreground">Para:</span> <strong>{result.to}</strong>
          </div>
          <div>
            <span className="text-muted-foreground">Assunto:</span> <strong>{result.subject}</strong>
          </div>
        </div>
        <pre className="text-xs whitespace-pre-wrap break-words bg-muted/40 border border-border rounded-lg p-3 max-h-72 overflow-y-auto font-sans">
          {result.body}
        </pre>
        <div className="flex flex-wrap justify-end gap-2">
          {result.link && (
            <Button type="button" size="sm" variant="outline" onClick={() => copy('link', result.link!)}>
              <Link2 className="w-3.5 h-3.5 mr-1.5" />
              {copied === 'link' ? 'Link copiado' : 'Copiar só o link'}
            </Button>
          )}
          <Button type="button" size="sm" onClick={() => copy('body', result.body)}>
            <Copy className="w-3.5 h-3.5 mr-1.5" />
            {copied === 'body' ? 'Texto copiado' : 'Copiar texto'}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
}
