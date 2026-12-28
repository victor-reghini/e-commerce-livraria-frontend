import type { FairEventDetail } from '@/types/events';

export function escapeHtml(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatMoney(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatPct(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatPeriodDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('pt-BR');
}

export function openPrintableFairEventReport(detail: FairEventDetail): void {
  const win = window.open('', '_blank', 'width=1200,height=840');
  if (!win) {
    alert('Permita pop-ups no navegador para abrir o relatório de impressão.');
    return;
  }

  const incomes = detail.financialEntries.filter((f) => f.entryType === 'INCOME');
  const expenses = detail.financialEntries.filter((f) => f.entryType === 'EXPENSE');

  const incomeRowsHtml =
    incomes.length > 0
      ? incomes
          .map(
            (i) => `
          <tr style="border-bottom: thin solid #eaeaea;">
            <td style="padding: 6px; border-right: thin solid #000000;">${escapeHtml(i.description)}</td>
            <td style="padding: 6px; text-align: right;">R$ ${formatMoney(i.value)}</td>
          </tr>`
          )
          .join('')
      : detail.summary.totalSalesRevenue > 0
      ? `
          <tr style="border-bottom: thin solid #eaeaea;">
            <td style="padding: 6px; border-right: thin solid #000000;">Vendas Registradas no Evento</td>
            <td style="padding: 6px; text-align: right;">R$ ${formatMoney(detail.summary.totalSalesRevenue)}</td>
          </tr>`
      : '<tr><td colspan="2" style="padding:6px; text-align:center; color:#888;">Nenhuma receita registrada</td></tr>';

  const expenseRowsHtml =
    expenses.length > 0
      ? expenses
          .map(
            (e) => `
          <tr style="border-bottom: thin solid #eaeaea;">
            <td style="padding: 6px; border-right: thin solid #000000;">${escapeHtml(e.description)}</td>
            <td style="padding: 6px; text-align: right;">R$ ${formatMoney(e.value)}</td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="2" style="padding:6px; text-align:center; color:#888;">Nenhuma despesa registrada</td></tr>';

  const isClosed = detail.status === 'FINALIZADO';
  const stockColLabel = isClosed ? 'Devolvidos' : 'Est. Atual';

  const productsSorted = [...detail.products].sort((a, b) =>
    a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' })
  );

  const productRowsHtml = productsSorted
    .map((p) => {
      const currentOrReturned = isClosed ? p.returnedQuantity : p.currentStock;
      return `
        <tr>
          <td class="td-product-left">${escapeHtml(p.title)}</td>
          <td class="td-product">${p.initialQuantity}</td>
          <td class="td-product">${currentOrReturned}</td>
          <td class="td-product">R$ ${formatMoney(p.coverPrice)}</td>
          <td class="td-product">R$ ${formatMoney(p.eventPrice)}</td>
          <td class="td-product">${p.donatedQuantity}</td>
          <td class="td-product">${p.deviationQuantity}</td>
          <td class="td-product">${p.soldQuantity}</td>
          <td class="td-product">R$ ${formatMoney(p.salesTotalAmount)}</td>
        </tr>`;
    })
    .join('');

  const totalCurrentOrReturned = isClosed
    ? detail.summary.totalReturnedQuantity
    : detail.summary.totalCurrentStock;

  const periodStr =
    detail.startDate || detail.endDate
      ? `${formatPeriodDate(detail.startDate)} até ${formatPeriodDate(detail.endDate)}`
      : 'Período não definido';

  const saldoColor = detail.summary.netBalance >= 0 ? '#1b74e4' : '#d63638';
  const defaultToday = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const locationLabel = detail.location ? escapeHtml(detail.location) : escapeHtml(detail.companyCode);

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Relatório de Vendas - ${escapeHtml(detail.name)}</title>
  <style>
    table { border-collapse: collapse; border-spacing: 0; empty-cells: show; width: 100%; }
    td, th { vertical-align: middle; font-size: 9pt; font-family: Arial, sans-serif; }
    * { margin: 0; box-sizing: border-box; }
    @page { size: A4 landscape; margin: 1cm; }
    .table-ta1 { writing-mode: horizontal-tb; direction: ltr; width: 100%; }
    .cell-header-main {
      font-size: 16pt; font-family: Arial, sans-serif; vertical-align: bottom;
      border: thin solid #000000; text-align: center !important; font-weight: bold;
      padding: 8px; background-color: #f2f2f2;
    }
    .cell-section-title {
      font-size: 10pt; font-family: Arial, sans-serif; vertical-align: bottom;
      border: thin solid #000000; text-align: center !important; font-weight: bold;
      background-color: #000000; color: #ffffff; padding: 5px;
    }
    .th-product {
      font-size: 9pt; font-family: Arial, sans-serif; border: thin solid #000000;
      font-weight: bold; background-color: #f2f2f2; padding: 4px; text-align: center;
    }
    .th-product-left {
      font-size: 9pt; font-family: Arial, sans-serif; border: thin solid #000000;
      font-weight: bold; background-color: #f2f2f2; padding: 4px; text-align: left;
    }
    .td-product { font-size: 9pt; font-family: Arial, sans-serif; border: thin solid #000000; padding: 4px; text-align: center; }
    .td-product-left { font-size: 9pt; font-family: Arial, sans-serif; border: thin solid #000000; padding: 4px; text-align: left; }
    .td-total { font-size: 9pt; font-family: Arial, sans-serif; border: thin solid #000000; font-weight: bold; background-color: #f9f9f9; padding: 5px; text-align: center; }
    .td-total-left { font-size: 9pt; font-family: Arial, sans-serif; border: thin solid #000000; font-weight: bold; background-color: #f9f9f9; padding: 5px; text-align: left; }
    .signature-container { width: 100%; margin-top: 2cm; page-break-inside: avoid; }
    .signature-box { text-align: center; vertical-align: top; width: 45%; border: none; }
    .signature-line { border-bottom: 1px solid #000000; margin: 0 auto 8px auto; width: 80%; }
    .signature-name { font-weight: bold; font-size: 9pt; font-family: Arial, sans-serif; }
    .signature-title { font-size: 8pt; font-family: Arial, sans-serif; color: #333; }
    .signature-date { text-align: right; font-size: 9pt; font-family: Arial, sans-serif; margin-bottom: 1.5cm; font-weight: bold; }
    .spacer-row { height: 0.4cm; }
    @media print {
      .modal-overlay, .print-controls { display: none !important; }
    }
    .modal-overlay {
      position: fixed; top: 0; left: 0; width: 100%; height: 100%;
      background: rgba(0, 0, 0, 0.6); display: flex; justify-content: center;
      align-items: center; z-index: 9999; font-family: Arial, sans-serif;
    }
    .modal-box {
      background: #fff; padding: 25px; border-radius: 8px;
      box-shadow: 0 4px 15px rgba(0, 0, 0, 0.3); width: 480px; max-width: 90%;
    }
    .modal-box h3 { margin-top: 0; margin-bottom: 15px; font-size: 14pt; border-bottom: 2px solid #000; padding-bottom: 8px; }
    .modal-field { margin-bottom: 12px; }
    .modal-field label { display: block; font-size: 8.5pt; font-weight: bold; margin-bottom: 4px; text-transform: uppercase; }
    .modal-field input { width: 100%; padding: 7px; border: 1px solid #ccc; border-radius: 4px; box-sizing: border-box; font-size: 9pt; }
    .modal-actions { text-align: right; margin-top: 20px; display: flex; justify-content: flex-end; gap: 8px; }
    .btn-confirm { background: #000; color: #fff; border: none; padding: 10px 18px; border-radius: 4px; cursor: pointer; font-weight: bold; }
    .btn-confirm:hover { background: #333; }
    .btn-secondary { background: #f2f2f2; color: #111; border: 1px solid #ccc; padding: 10px 14px; border-radius: 4px; cursor: pointer; font-weight: bold; }
    .modal-grid { display: flex; gap: 10px; }
    .print-controls { padding: 8px 16px; background: #111; color: #fff; display: flex; justify-content: space-between; align-items: center; font-family: Arial, sans-serif; font-size: 9pt; margin-bottom: 12px; }
  </style>
</head>
<body dir="ltr">
  <div class="print-controls">
    <span>Pré-visualização do Relatório de Evento (A4 Paisagem)</span>
    <div>
      <button class="btn-secondary" onclick="document.getElementById('modalSignature').style.display='flex'" style="padding: 5px 10px; font-size: 8.5pt;">Configurar Assinaturas</button>
      <button class="btn-confirm" onclick="window.print()" style="padding: 5px 12px; font-size: 8.5pt; margin-left: 6px; border: 1px solid #fff;">Imprimir</button>
    </div>
  </div>

  <div id="modalSignature" class="modal-overlay">
    <div class="modal-box">
      <h3>Dados para Assinatura e Emissão</h3>
      <div class="modal-field">
        <label>Data de Emissão / Local:</label>
        <input type="text" id="input_doc_date" value="${escapeHtml(defaultToday)}" placeholder="Ex: Maringá, ${escapeHtml(defaultToday)}">
      </div>
      <hr style="margin: 15px 0; border: 0; border-top: 1px solid #eee;" />
      <div class="modal-grid">
        <div class="modal-field" style="flex:1;">
          <label>Nome (Assinatura 1):</label>
          <input type="text" id="input_sig1_name" placeholder="Ex: João da Silva">
        </div>
        <div class="modal-field" style="flex:1;">
          <label>Cargo (Assinatura 1):</label>
          <input type="text" id="input_sig1_title" value="Responsável pelo Evento">
        </div>
      </div>
      <div class="modal-grid">
        <div class="modal-field" style="flex:1;">
          <label>Nome (Assinatura 2):</label>
          <input type="text" id="input_sig2_name" placeholder="Ex: Maria Oliveira">
        </div>
        <div class="modal-field" style="flex:1;">
          <label>Cargo (Assinatura 2):</label>
          <input type="text" id="input_sig2_title" value="Gerente Comercial">
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" onclick="document.getElementById('modalSignature').style.display='none'">Apenas Visualizar</button>
        <button type="button" class="btn-confirm" onclick="applyAndPrint()">Gerar Relatório e Imprimir</button>
      </div>
    </div>
  </div>

  <table class="table-ta1">
    <tr>
      <td colspan="9" class="cell-header-main">
        ${escapeHtml(detail.name)} - ${locationLabel} - ${escapeHtml(periodStr)}
      </td>
    </tr>
    <tr class="spacer-row"><td colspan="9"></td></tr>
    <tr>
      <td colspan="9" class="cell-section-title">RELATÓRIO DE VENDAS</td>
    </tr>
  </table>

  <table class="table-ta1" style="margin-top: -1px;">
    <thead>
      <tr>
        <th class="th-product-left" style="width: 48%;">Título</th>
        <th class="th-product" style="width: 6%;">Est. Inicial</th>
        <th class="th-product" style="width: 7%;">${stockColLabel}</th>
        <th class="th-product" style="width: 7%;">Preço de Capa</th>
        <th class="th-product" style="width: 7%;">Preço Evento</th>
        <th class="th-product" style="width: 5%;">Doações</th>
        <th class="th-product" style="width: 6%;">Extravios</th>
        <th class="th-product" style="width: 6%;">Vendas</th>
        <th class="th-product" style="width: 8%;">R$ Vendas</th>
      </tr>
    </thead>
    <tbody>
      ${productRowsHtml || '<tr><td colspan="9" class="td-product">Nenhum produto vinculado ao evento</td></tr>'}
    </tbody>
    <tfoot>
      <tr>
        <td class="td-total-left">TOTAIS:</td>
        <td class="td-total">${detail.summary.totalInitialQuantity}</td>
        <td class="td-total">${totalCurrentOrReturned}</td>
        <td class="td-total" style="background-color: #f2f2f2;">---</td>
        <td class="td-total" style="background-color: #f2f2f2;">---</td>
        <td class="td-total">${detail.summary.totalDonatedQuantity}</td>
        <td class="td-total">${detail.summary.totalDeviationQuantity}</td>
        <td class="td-total">${detail.summary.totalSoldQuantity}</td>
        <td class="td-total">R$ ${formatMoney(detail.summary.totalSalesRevenue)}</td>
      </tr>
    </tfoot>
  </table>

  <div style="font-size: 8pt; color: #444; font-family: Arial, sans-serif; margin-top: 8px; margin-bottom: 16px; background: #fafafa; padding: 6px 10px; border: thin solid #000000; display: inline-block;">
    <span style="margin-right: 20px;"><strong>Porcentagem Vendida:</strong> ${formatPct(detail.summary.pctSold)}%</span>
    <span style="margin-right: 20px;"><strong>Porcentagem Doada:</strong> ${formatPct(detail.summary.pctDonated)}%</span>
    <span style="margin-right: 20px;"><strong>Porcentagem Devolvida:</strong> ${formatPct(detail.summary.pctReturned)}%</span>
    <span><strong>Porcentagem Extraviada:</strong> ${formatPct(detail.summary.pctDeviated)}%</span>
  </div>

  ${
    detail.notes
      ? `<div style="font-size: 9pt; font-family: Arial, sans-serif; margin-top: 4px; margin-bottom: 18px; width: 100%; background: #fafafa; padding: 6px 10px; border: thin solid #000000;"><p>${escapeHtml(detail.notes)}</p></div>`
      : ''
  }

  <div style="margin-top: 10px; margin-bottom: 25px; display: flex; gap: 20px; align-items: flex-start;">
    <div style="flex: 1;">
      <table style="width: 100%; border-collapse: collapse; border: thin solid #000000; font-family: Arial, sans-serif; font-size: 9pt;">
        <thead>
          <tr style="background-color: #f2f2f2; border-bottom: thin solid #000000;">
            <th style="padding: 6px; text-align: left; font-weight: bold; border-right: thin solid #000000;">Receitas</th>
            <th style="padding: 6px; text-align: right; font-weight: bold; width: 120px;">Valor</th>
          </tr>
        </thead>
        <tbody>
          ${incomeRowsHtml}
          <tr style="background-color: #f9f9f9; font-weight: bold; border-top: thin solid #000000;">
            <td style="padding: 6px; border-right: thin solid #000000;">Total de Receitas</td>
            <td style="padding: 6px; text-align: right;">R$ ${formatMoney(detail.summary.totalIncomes)}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div style="flex: 1;">
      <table style="width: 100%; border-collapse: collapse; border: thin solid #000000; font-family: Arial, sans-serif; font-size: 9pt;">
        <thead>
          <tr style="background-color: #f2f2f2; border-bottom: thin solid #000000;">
            <th style="padding: 6px; text-align: left; font-weight: bold; border-right: thin solid #000000;">Despesas</th>
            <th style="padding: 6px; text-align: right; font-weight: bold; width: 120px;">Valor</th>
          </tr>
        </thead>
        <tbody>
          ${expenseRowsHtml}
          <tr style="background-color: #f9f9f9; font-weight: bold; border-top: thin solid #000000;">
            <td style="padding: 6px; border-right: thin solid #000000;">Total de Despesas</td>
            <td style="padding: 6px; text-align: right;">R$ ${formatMoney(detail.summary.totalExpenses)}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div style="width: 260px;">
      <table style="width: 100%; border-collapse: collapse; border: thin solid #000000; font-family: Arial, sans-serif; font-size: 9pt;">
        <thead>
          <tr style="background-color: #000000; color: #ffffff;">
            <th colspan="2" style="padding: 6px; text-align: center; font-weight: bold;">BALANÇO DO EVENTO</th>
          </tr>
        </thead>
        <tbody>
          <tr style="border-bottom: thin solid #eaeaea;">
            <td style="padding: 6px; border-right: thin solid #000000;">Total Receita:</td>
            <td style="padding: 6px; text-align: right;">R$ ${formatMoney(detail.summary.totalIncomes)}</td>
          </tr>
          <tr style="border-bottom: thin solid #eaeaea;">
            <td style="padding: 6px; border-right: thin solid #000000;">Total Despesas:</td>
            <td style="padding: 6px; text-align: right;">R$ ${formatMoney(detail.summary.totalExpenses)}</td>
          </tr>
          <tr style="background-color: #f2f2f2; font-weight: bold; border-top: thin solid #000000;">
            <td style="padding: 8px 6px; border-right: thin solid #000000; font-size: 10pt;">SALDO:</td>
            <td style="padding: 8px 6px; text-align: right; font-size: 10pt; color: ${saldoColor};">R$ ${formatMoney(detail.summary.netBalance)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <div style="margin-top: 1cm;">
    <div id="display_doc_date" class="signature-date">Data: ____/____/________</div>
    <table class="signature-container">
      <tr>
        <td class="signature-box">
          <div class="signature-line"></div>
          <div id="display_sig1_name" class="signature-name">Nome do Responsável 1</div>
          <div id="display_sig1_title" class="signature-title">Cargo / Função</div>
        </td>
        <td style="width: 10%; border: none;"></td>
        <td class="signature-box">
          <div class="signature-line"></div>
          <div id="display_sig2_name" class="signature-name">Nome do Responsável 2</div>
          <div id="display_sig2_title" class="signature-title">Cargo / Função</div>
        </td>
      </tr>
    </table>
  </div>

  <script>
    function applyAndPrint() {
      var dateVal = document.getElementById('input_doc_date').value;
      var sig1Name = document.getElementById('input_sig1_name').value;
      var sig1Title = document.getElementById('input_sig1_title').value;
      var sig2Name = document.getElementById('input_sig2_name').value;
      var sig2Title = document.getElementById('input_sig2_title').value;
      if (dateVal) document.getElementById('display_doc_date').innerText = dateVal;
      if (sig1Name) document.getElementById('display_sig1_name').innerText = sig1Name;
      if (sig1Title) document.getElementById('display_sig1_title').innerText = sig1Title;
      if (sig2Name) document.getElementById('display_sig2_name').innerText = sig2Name;
      if (sig2Title) document.getElementById('display_sig2_title').innerText = sig2Title;
      document.getElementById('modalSignature').style.display = 'none';
      setTimeout(function() { window.print(); }, 300);
    }
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function exportFairEventCsv(detail: FairEventDetail): void {
  const isClosed = detail.status === 'FINALIZADO';
  const rows: string[][] = [
    ['Evento', detail.name, 'Codigo', detail.companyCode, 'Status', detail.status],
    ['Local', detail.location || '', 'Inicio', detail.startDate || '', 'Fim', detail.endDate || ''],
    [],
    [
      'SKU',
      'Titulo',
      'Estoque Inicial',
      isClosed ? 'Devolvidos' : 'Estoque Atual',
      'Preço de Capa',
      'Preco Evento',
      'Doacoes',
      'Extravios',
      'Vendas (Un)',
      'Receita Vendas (R$)',
    ],
  ];

  const sorted = [...detail.products].sort((a, b) =>
    a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' })
  );

  for (const p of sorted) {
    rows.push([
      p.skuCode,
      p.title,
      String(p.initialQuantity),
      String(isClosed ? p.returnedQuantity : p.currentStock),
      p.coverPrice.toFixed(2),
      p.eventPrice.toFixed(2),
      String(p.donatedQuantity),
      String(p.deviationQuantity),
      String(p.soldQuantity),
      p.salesTotalAmount.toFixed(2),
    ]);
  }

  rows.push([]);
  rows.push([
    'TOTAIS',
    '',
    String(detail.summary.totalInitialQuantity),
    String(isClosed ? detail.summary.totalReturnedQuantity : detail.summary.totalCurrentStock),
    '',
    '',
    String(detail.summary.totalDonatedQuantity),
    String(detail.summary.totalDeviationQuantity),
    String(detail.summary.totalSoldQuantity),
    detail.summary.totalSalesRevenue.toFixed(2),
  ]);

  rows.push([]);
  rows.push(['Tipo Financeiro', 'Descricao', 'Valor (R$)']);
  for (const f of detail.financialEntries) {
    rows.push([
      f.entryType === 'INCOME' ? 'Receita' : 'Despesa',
      f.description,
      f.value.toFixed(2),
    ]);
  }
  rows.push(['Total Receitas', '', detail.summary.totalIncomes.toFixed(2)]);
  rows.push(['Total Despesas', '', detail.summary.totalExpenses.toFixed(2)]);
  rows.push(['Saldo', '', detail.summary.netBalance.toFixed(2)]);

  downloadCsv(rows, `${detail.companyCode.toLowerCase()}-relatorio-evento.csv`);
}

export function downloadCsv(rows: string[][], fileName: string): void {
  const csvContent =
    '\uFEFF' +
    rows
      .map((row) =>
        row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';')
      )
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
