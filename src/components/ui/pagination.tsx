'use client';

import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './button';

export interface PaginationResult<T> {
  page: number;
  setPage: (nextPage: number) => void;
  pageSize: number;
  setPageSize: (nextSize: number) => void;
  totalItems: number;
  totalPages: number;
  paginatedItems: T[];
}

export function usePagination<T>(items: T[], defaultPageSize = 20): PaginationResult<T> {
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState(defaultPageSize);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  const setPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setPageState(clamped);
  };

  const setPageSize = (nextSize: number) => {
    setPageSizeState(Math.max(1, nextSize));
    setPageState(1);
  };

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    paginatedItems,
  };
}

interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
  pageSizeOptions?: number[];
  variant?: 'default' | 'pdv';
  className?: string;
}

function buildPageRange(current: number, total: number): Array<number | 'ellipsis-l' | 'ellipsis-r'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | 'ellipsis-l' | 'ellipsis-r'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis-l');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < total - 1) pages.push('ellipsis-r');
  pages.push(total);
  return pages;
}

export function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  variant = 'default',
  className = '',
}: PaginationProps) {
  if (totalItems === 0) {
    return null;
  }

  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, page * pageSize);
  const pageTokens = buildPageRange(page, totalPages);

  const isPdv = variant === 'pdv';
  const containerClass = isPdv
    ? 'border-t border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300'
    : 'border-t border-border text-muted-foreground';
  const selectClass = isPdv
    ? 'h-8 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500'
    : 'h-8 rounded-md border border-input bg-card px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring';

  return (
    <div
      className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${containerClass} ${className}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Mostrando <strong className={isPdv ? 'text-slate-900 dark:text-white' : 'text-foreground'}>{startItem}</strong>
          –<strong className={isPdv ? 'text-slate-900 dark:text-white' : 'text-foreground'}>{endItem}</strong> de{' '}
          <strong className={isPdv ? 'text-slate-900 dark:text-white' : 'text-foreground'}>{totalItems}</strong>{' '}
          registro(s)
        </span>

        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5">
            <span>Por página:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label="Itens por página"
              className={selectClass}
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1 flex-wrap">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className={`h-8 px-2 text-xs ${
              isPdv ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-70 dark:disabled:opacity-50' : ''
            }`}
            aria-label="Página anterior"
          >
            <ChevronLeft className="w-3.5 h-3.5 sm:mr-1" />
            <span className="hidden sm:inline">Anterior</span>
          </Button>

          {pageTokens.map((token) => {
            if (token === 'ellipsis-l' || token === 'ellipsis-r') {
              return (
                <span key={token} className="px-1.5 select-none opacity-60">
                  ...
                </span>
              );
            }
            const isActive = token === page;
            return (
              <Button
                key={token}
                type="button"
                size="sm"
                variant={isActive ? 'default' : 'outline'}
                onClick={() => onPageChange(token)}
                className={`h-8 min-w-8 px-2 text-xs ${
                  !isActive && isPdv
                    ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    : ''
                }`}
              >
                {token}
              </Button>
            );
          })}

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className={`h-8 px-2 text-xs ${
              isPdv ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-70 dark:disabled:opacity-50' : ''
            }`}
            aria-label="Próxima página"
          >
            <span className="hidden sm:inline">Próxima</span>
            <ChevronRight className="w-3.5 h-3.5 sm:ml-1" />
          </Button>
        </div>
      )}
    </div>
  );
}
