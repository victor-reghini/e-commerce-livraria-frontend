import * as React from 'react';
import { cn } from '@/lib/utils/cn';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'pdv';
}

export function Skeleton({ className, variant = 'default', ...props }: SkeletonProps) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-md',
        variant === 'pdv' ? 'bg-slate-200 dark:bg-slate-700/60' : 'bg-muted',
        className
      )}
      {...props}
    />
  );
}

export function BookGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando livros..."
      className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-border bg-card overflow-hidden flex flex-col"
        >
          <Skeleton className="h-56 w-full rounded-none" />
          <div className="p-4 flex-1 flex flex-col gap-2.5">
            <Skeleton className="h-4 w-20 rounded-full" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
            <Skeleton className="h-3 w-1/2" />
            <div className="mt-auto pt-3 border-t border-border/60 flex items-center justify-between gap-2">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function StorefrontPageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando loja..."
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8"
    >
      <Skeleton className="h-56 sm:h-64 w-full rounded-2xl" />
      <Skeleton className="h-14 w-full rounded-xl" />
      <BookGridSkeleton count={8} />
    </div>
  );
}

export function BookDetailSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando ficha do livro..."
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8"
    >
      <Skeleton className="h-4 w-48" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-4">
          <Skeleton className="aspect-[3/4] w-full max-w-md mx-auto rounded-2xl" />
          <div className="flex items-center justify-center gap-2.5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-16 w-14 rounded-lg" />
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-5">
          <Skeleton className="h-5 w-24 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-5/6" />
            <Skeleton className="h-4 w-1/3" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-9 w-28 rounded-lg" />
            <Skeleton className="h-9 w-28 rounded-lg" />
            <Skeleton className="h-9 w-28 rounded-lg" />
          </div>
          <div className="rounded-xl border border-border bg-card p-6 space-y-4">
            <Skeleton className="h-8 w-36" />
            <div className="flex gap-3">
              <Skeleton className="h-11 flex-1 rounded-lg" />
              <Skeleton className="h-11 w-32 rounded-lg" />
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-5 space-y-3">
            <Skeleton className="h-4 w-40" />
            <div className="flex gap-2">
              <Skeleton className="h-10 flex-1 rounded-md" />
              <Skeleton className="h-10 w-28 rounded-md" />
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-5 space-y-2.5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-11/12" />
            <Skeleton className="h-3.5 w-4/5" />
          </div>
        </div>
      </div>
    </div>
  );
}

const MIDDLE_COL_WIDTHS = ['w-24', 'w-20', 'w-28', 'w-16'];

export interface TableRowsSkeletonProps {
  rows?: number;
  columns?: number;
  hasThumbnail?: boolean;
  avatarRounded?: boolean;
}

export function TableRowsSkeleton({
  rows = 6,
  columns = 5,
  hasThumbnail = false,
  avatarRounded = false,
}: TableRowsSkeletonProps) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <tr key={rowIdx} className="border-t border-border/60">
          {Array.from({ length: columns }).map((__, colIdx) => {
            if (colIdx === 0) {
              return (
                <td key={colIdx} className="px-4 py-3">
                  {hasThumbnail ? (
                    <div className="flex items-center gap-3">
                      <Skeleton
                        className={cn(
                          'shrink-0',
                          avatarRounded ? 'w-9 h-9 rounded-full' : 'w-9 h-12 rounded'
                        )}
                      />
                      <div className="space-y-1.5">
                        <Skeleton className="h-3.5 w-36" />
                        <Skeleton className="h-3 w-24" />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-32" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  )}
                </td>
              );
            }

            if (colIdx === columns - 1) {
              return (
                <td key={colIdx} className="px-4 py-3 text-right">
                  <Skeleton className="h-7 w-20 ml-auto rounded-md" />
                </td>
              );
            }

            const widthClass = MIDDLE_COL_WIDTHS[(rowIdx + colIdx) % MIDDLE_COL_WIDTHS.length];
            return (
              <td key={colIdx} className="px-4 py-3">
                <Skeleton className={cn('h-3.5', widthClass)} />
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

export function TableCardSkeleton({
  rows = 6,
  columns = 6,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando tabela..."
      className="overflow-x-auto"
    >
      <table className="w-full text-sm">
        <thead className="bg-muted/40 border-b border-border">
          <tr>
            {Array.from({ length: columns }).map((_, idx) => (
              <th key={idx} className="px-4 py-3 text-left">
                <Skeleton className={cn('h-3 w-20', idx === columns - 1 && 'ml-auto')} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <TableRowsSkeleton rows={rows} columns={columns} />
        </tbody>
      </table>
    </div>
  );
}

export function ListCardsSkeleton({
  count = 3,
  variant,
}: {
  count?: number;
  variant: 'banner' | 'order' | 'form';
}) {
  if (variant === 'form') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Carregando formulário..."
        className="max-w-5xl mx-auto space-y-6"
      >
        <div className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="rounded-xl border border-border bg-card p-6 space-y-5">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3.5 w-72 max-w-full" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((__, fieldIdx) => (
                <div key={fieldIdx} className="space-y-2">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-10 w-full rounded-md" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'banner') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Carregando banners..."
        className="space-y-3"
      >
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-border bg-card p-4 flex flex-col md:flex-row gap-4 items-start md:items-center"
          >
            <Skeleton className="w-full md:w-56 h-28 rounded-lg shrink-0" />
            <div className="flex-1 min-w-0 space-y-2.5 w-full">
              <div className="flex gap-2">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
              <Skeleton className="h-8 w-8 rounded-md" />
              <Skeleton className="h-8 w-8 rounded-md" />
              <Skeleton className="h-8 w-8 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando pedidos..."
      className="space-y-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
          <div className="pt-2 border-t border-border/60 flex items-center justify-between">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-5 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PdvProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className="p-3 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex gap-3 items-stretch"
        >
          <Skeleton variant="pdv" className="w-14 h-20 rounded-lg shrink-0" />
          <div className="flex-1 flex flex-col justify-between py-0.5 space-y-2">
            <div className="space-y-1.5">
              <Skeleton variant="pdv" className="h-3.5 w-5/6" />
              <Skeleton variant="pdv" className="h-3 w-1/2" />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Skeleton variant="pdv" className="h-4 w-20" />
              <Skeleton variant="pdv" className="h-4 w-12 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

export function PdvScreenSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando terminal PDV..."
      className="flex-1 p-4 md:p-6 space-y-4"
    >
      <Skeleton variant="pdv" className="h-12 w-full rounded-xl" />
      <Skeleton variant="pdv" className="h-10 w-80 max-w-full rounded-xl" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-3">
          <Skeleton variant="pdv" className="h-11 w-full rounded-xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <PdvProductGridSkeleton count={6} />
          </div>
        </div>
        <div className="lg:col-span-5">
          <div className="rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 h-[460px] flex flex-col justify-between">
            <div className="space-y-3">
              <Skeleton variant="pdv" className="h-5 w-40" />
              <Skeleton variant="pdv" className="h-16 w-full rounded-xl" />
              <Skeleton variant="pdv" className="h-16 w-full rounded-xl" />
            </div>
            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-700">
              <div className="flex justify-between">
                <Skeleton variant="pdv" className="h-4 w-24" />
                <Skeleton variant="pdv" className="h-6 w-28" />
              </div>
              <Skeleton variant="pdv" className="h-11 w-full rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
