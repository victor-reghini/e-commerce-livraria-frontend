import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from './button';

/** Aviso de consulta que falhou, com a opção de tentar de novo. */
export function LoadError({
  message,
  onRetry,
  className,
}: {
  message: string | null;
  onRetry?: () => void;
  className?: string;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={cn(
        'p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex flex-wrap items-center justify-between gap-2',
        className
      )}
    >
      <span className="flex items-center gap-2 min-w-0">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{message}</span>
      </span>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          Tentar novamente
        </Button>
      )}
    </div>
  );
}
