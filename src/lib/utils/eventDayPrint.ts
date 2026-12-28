import type { EventDayDetail, FairEventDetail } from '@/types/events';
import { formatDate } from './formatters';
import { downloadCsv, escapeHtml, formatMoney, formatPeriodDate } from './eventReportPrint';

const STATUS_LABELS = {
  ABERTO: 'Em aberto (valores parciais)',
  FECHADO: 'Fechado sem diferença',
  FECHADO_COM_DIFERENCA: 'Fechado com diferença',
};

const money = (v: number | null) => (v === null ? '' : `R$ ${formatMoney(v)}`);
const total = (values: Array<number | null>) =>
  values.reduce<number>((sum, v) => sum + (v ?? 0), 0);

export function openPrintableEventDay(event: FairEventDetail, day: EventDayDetail): void {
  const win = window.open('', '_blank', 'width=900,height=840');
  if (!win) {
    alert('Permita pop-ups no navegador para abrir a impressão.');
    return;
  }
  const closing = day.closings.find((c) => !c.reopenedAt);
  const reopened = day.closings.filter((c) => c.reopenedAt);

  const paymentRows = day.payments
    .map(
      (p) => `<tr><td class="l">${escapeHtml(p.label)}</td><td>${p.salesCount}</td><td>${money(p.expected)}</td>
        <td>${money(p.counted)}</td><td>${money(p.difference)}</td></tr>`
    )
    .join('');
  const itemRows = day.items
    .map(
      (i) => `<tr><td class="l">${escapeHtml(i.title)}<br><small>${escapeHtml(i.skuCode)}</small></td>
        <td>${i.soldQuantity}</td><td>${i.donatedQuantity}</td><td>${i.stockOut}</td>
        <td>${i.expectedStock ?? 'kit'}</td><td>${i.countedStock ?? ''}</td><td>${i.difference ?? ''}</td></tr>`
    )
    .join('');
  const text = (label: string, value?: string | null) =>
    value ? `<p><strong>${label}:</strong> ${escapeHtml(value)}</p>` : '';

  win.document.open();
  win.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Conferência ${formatPeriodDate(day.date)} - ${escapeHtml(event.name)}</title>
  <style>
    @page { size: A4; margin: 1cm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, sans-serif; font-size: 9pt; margin: 0; padding: 12px; }
    h1 { font-size: 14pt; margin: 0 0 4px; }
    p { margin: 4px 0; white-space: pre-wrap; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0; }
    th, td { border: thin solid #000; padding: 4px; text-align: center; }
    th { background: #f2f2f2; }
    .l { text-align: left; }
    tfoot td { font-weight: bold; background: #f9f9f9; }
    tr { page-break-inside: avoid; }
    .sign { display: flex; gap: 10%; margin-top: 2cm; text-align: center; }
    .sign div { flex: 1; border-top: 1px solid #000; padding-top: 4px; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <button onclick="window.print()" style="float: right; padding: 8px 14px;">Imprimir</button>
  <h1>Conferência do dia ${formatPeriodDate(day.date)}</h1>
  <p>${escapeHtml(event.name)} (${escapeHtml(event.companyCode)})${event.location ? ` - ${escapeHtml(event.location)}` : ''}</p>
  <p><strong>Situação:</strong> ${STATUS_LABELS[day.status]}${
    closing ? ` por ${escapeHtml(closing.closedByName)} em ${formatDate(closing.closedAt, true)}` : ''
  }</p>
  <p><strong>Vendas:</strong> ${day.salesCount} (${day.cancelledCount} cancelada(s), fora dos totais)</p>
  <table>
    <thead><tr><th class="l">Forma de pagamento</th><th>Vendas</th><th>Esperado</th><th>Contado</th><th>Diferença</th></tr></thead>
    <tbody>${paymentRows}</tbody>
    <tfoot><tr><td class="l">Total</td><td>${day.salesCount}</td><td>${money(day.expectedTotal)}</td>
      <td>${closing ? money(closing.countedTotal) : ''}</td><td>${closing ? money(closing.differenceTotal) : ''}</td></tr></tfoot>
  </table>
  ${text('Justificativa', closing?.justification)}
  ${text('Observações', closing?.notes)}
  <table>
    <thead><tr><th class="l">Item</th><th>Vendidos</th><th>Doados</th><th>Saídas do estoque</th><th>Saldo esperado</th><th>Contado</th><th>Diferença</th></tr></thead>
    <tbody>${itemRows || '<tr><td colspan="7">Nenhum item</td></tr>'}</tbody>
    <tfoot><tr><td class="l">Total</td><td>${total(day.items.map((i) => i.soldQuantity))}</td>
      <td>${total(day.items.map((i) => i.donatedQuantity))}</td><td>${total(day.items.map((i) => i.stockOut))}</td>
      <td>${total(day.items.map((i) => i.expectedStock))}</td><td></td><td>${closing ? total(day.items.map((i) => i.difference)) : ''}</td></tr></tfoot>
  </table>
  ${reopened
    .map(
      (c) => `<p>Fechamento anterior: ${escapeHtml(c.closedByName)} em ${formatDate(c.closedAt, true)}, contado ${money(c.countedTotal)}.
Reaberto por ${escapeHtml(c.reopenedByName)} em ${formatDate(c.reopenedAt || '', true)}: ${escapeHtml(c.reopenReason)}</p>`
    )
    .join('')}
  <div class="sign"><div>Responsável pela conferência</div><div>Gerente</div></div>
</body>
</html>`);
  win.document.close();
}

export function exportEventDayCsv(event: FairEventDetail, day: EventDayDetail): void {
  const closing = day.closings.find((c) => !c.reopenedAt);
  const value = (v: number | null) => (v === null ? '' : v.toFixed(2));
  const count = (v: number | null) => (v === null ? '' : String(v));
  downloadCsv(
    [
      ['Evento', event.name, 'Codigo', event.companyCode, 'Dia', day.date, 'Situacao', STATUS_LABELS[day.status]],
      ['Fechado por', closing?.closedByName || '', 'Em', closing ? formatDate(closing.closedAt, true) : ''],
      ['Justificativa', closing?.justification || ''],
      ['Observacoes', closing?.notes || ''],
      [],
      ['Forma de pagamento', 'Vendas', 'Esperado (R$)', 'Contado (R$)', 'Diferenca (R$)'],
      ...day.payments.map((p) => [
        p.label, String(p.salesCount), value(p.expected), value(p.counted), value(p.difference),
      ]),
      ['Total', String(day.salesCount), value(day.expectedTotal), value(closing?.countedTotal ?? null), value(closing?.differenceTotal ?? null)],
      [],
      ['SKU', 'Titulo', 'Vendidos', 'Doados', 'Saidas do estoque', 'Saldo esperado', 'Contado', 'Diferenca'],
      ...day.items.map((i) => [
        i.skuCode, i.title, String(i.soldQuantity), String(i.donatedQuantity), String(i.stockOut),
        count(i.expectedStock), count(i.countedStock), count(i.difference),
      ]),
    ],
    `${event.companyCode.toLowerCase()}-conferencia-${day.date}.csv`
  );
}
