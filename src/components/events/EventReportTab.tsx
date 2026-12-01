'use client';

import React from 'react';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import { exportFairEventCsv, openPrintableFairEventReport } from '@/lib/utils/eventReportPrint';
import type { FairEventDetail } from '@/types/events';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Printer, Download } from 'lucide-react';

interface EventReportTabProps {
  detail: FairEventDetail;
}

export function EventReportTab({ detail }: EventReportTabProps) {
  const isClosed = detail.status === 'FINALIZADO';

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="p-5 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-base">Relatório Consolidado & Impressão</CardTitle>
            <CardDescription className="text-xs">
              Pré-visualização fiel ao documento de prestação de contas (formato A4 paisagem com assinaturas).
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => exportFairEventCsv(detail)}>
              <Download className="w-4 h-4 mr-1.5" />
              Exportar CSV
            </Button>
            <Button type="button" size="sm" onClick={() => openPrintableFairEventReport(detail)}>
              <Printer className="w-4 h-4 mr-1.5" />
              Imprimir Relatório (A4 Paisagem)
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-5 pt-2 space-y-5">
          {/* Percentages Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-muted/40 border border-border">
              <span className="text-[11px] text-muted-foreground block">Porcentagem Vendida</span>
              <span className="text-lg font-bold text-foreground">
                {detail.summary.pctSold.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}%
              </span>
            </div>
            <div className="p-3 rounded-lg bg-muted/40 border border-border">
              <span className="text-[11px] text-muted-foreground block">Porcentagem Doada</span>
              <span className="text-lg font-bold text-foreground">
                {detail.summary.pctDonated.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}%
              </span>
            </div>
            <div className="p-3 rounded-lg bg-muted/40 border border-border">
              <span className="text-[11px] text-muted-foreground block">
                {isClosed ? 'Porcentagem Devolvida' : 'Em Estoque Atual'}
              </span>
              <span className="text-lg font-bold text-foreground">
                {detail.summary.pctReturned.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}%
              </span>
            </div>
            <div className="p-3 rounded-lg bg-muted/40 border border-border">
              <span className="text-[11px] text-muted-foreground block">Porcentagem Extraviada</span>
              <span className="text-lg font-bold text-amber-600">
                {detail.summary.pctDeviated.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}%
              </span>
            </div>
          </div>

          {/* Summary Financial Preview */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl border border-border">
              <h4 className="font-bold uppercase text-muted-foreground mb-2">Receitas</h4>
              <p className="text-xl font-bold text-foreground">
                {formatCurrencyBRL(detail.summary.totalIncomes)}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-border">
              <h4 className="font-bold uppercase text-muted-foreground mb-2">Despesas</h4>
              <p className="text-xl font-bold text-destructive">
                {formatCurrencyBRL(detail.summary.totalExpenses)}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-primary/30 bg-primary/5">
              <h4 className="font-bold uppercase text-muted-foreground mb-2">Saldo Final</h4>
              <p
                className={`text-xl font-bold ${
                  detail.summary.netBalance >= 0
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-destructive'
                }`}
              >
                {formatCurrencyBRL(detail.summary.netBalance)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
