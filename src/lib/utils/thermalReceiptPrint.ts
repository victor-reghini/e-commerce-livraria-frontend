import type { PaymentMethod, ThermalReceipt } from '@/types/pos';

const PAYMENT_NAMES: Record<PaymentMethod, string> = {
  DINHEIRO: 'Dinheiro',
  PIX: 'PIX',
  CARTAO_DEBITO: 'Cartao Debito',
  CARTAO_CREDITO: 'Cartao Credito',
  OUTRO: 'Outros',
};

function fmtBrl(value: number): string {
  return `R$ ${Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function escapeHtml(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function openPrintableThermalReceipt(receipt: ThermalReceipt): void {
  const win = window.open('', '_blank', 'width=400,height=720');
  if (!win) {
    alert('Permita pop-ups para imprimir o cupom.');
    return;
  }

  const emittedAt = receipt.emissionDate
    ? new Date(receipt.emissionDate).toLocaleString('pt-BR')
    : new Date().toLocaleString('pt-BR');

  const itemsHtml = receipt.items
    .map(
      (i) => `
      <div class="item">
        <div class="item-title">${escapeHtml(i.skuCode)} - ${escapeHtml(i.title)}</div>
        <div class="row">
          <span>${i.quantity} un x ${fmtBrl(i.unitPrice)}</span>
          <strong>${fmtBrl(i.subtotal)}</strong>
        </div>
      </div>`
    )
    .join('');

  const paymentsHtml = receipt.payments
    .map(
      (p) => `
      <div class="row">
        <span>${PAYMENT_NAMES[p.paymentMethod] || p.paymentMethod}</span>
        <span>${fmtBrl(p.amount)}</span>
      </div>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Cupom ${escapeHtml(receipt.saleNumber)}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: 11px;
      line-height: 1.35;
      color: #000;
      width: 72mm;
      margin: 0 auto;
      padding: 8px 4px;
    }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .divider { border-top: 1px dashed #000; margin: 6px 0; }
    .row { display: flex; justify-content: space-between; gap: 6px; }
    .item { margin-bottom: 5px; }
    .item-title { word-break: break-word; font-weight: 600; }
    .nfce { font-size: 9px; word-break: break-all; text-align: center; margin-top: 4px; }
    .actions { text-align: center; margin-bottom: 10px; }
    .btn {
      background: #111; color: #fff; border: none; padding: 6px 12px;
      font-size: 11px; border-radius: 4px; cursor: pointer;
    }
    @media print { .actions { display: none !important; } }
  </style>
</head>
<body>
  <div class="actions">
    <button class="btn" onclick="window.print()">Imprimir Cupom (80mm)</button>
  </div>

  <div class="center bold">${escapeHtml(receipt.companyName)}</div>
  ${receipt.companyCnpj ? `<div class="center">CNPJ: ${escapeHtml(receipt.companyCnpj)}</div>` : ''}
  <div class="center">${escapeHtml(receipt.address)}</div>
  <div class="divider"></div>
  <div class="center bold">CUPOM NAO FISCAL / EXTRATO NFC-e</div>
  <div class="row"><span>Venda: ${escapeHtml(receipt.saleNumber)}</span><span>${escapeHtml(emittedAt)}</span></div>
  <div>Operador: ${escapeHtml(receipt.operatorName)}</div>
  <div class="divider"></div>

  ${itemsHtml}

  <div class="divider"></div>
  <div class="row"><span>Subtotal</span><span>${fmtBrl(receipt.subtotal)}</span></div>
  ${
    receipt.discount > 0
      ? `<div class="row"><span>Desconto</span><span>- ${fmtBrl(receipt.discount)}</span></div>`
      : ''
  }
  <div class="row bold" style="font-size: 13px; margin-top: 2px;">
    <span>TOTAL</span>
    <span>${fmtBrl(receipt.total)}</span>
  </div>

  <div class="divider"></div>
  <div class="bold" style="margin-bottom: 2px;">PAGAMENTOS</div>
  ${paymentsHtml}
  ${
    receipt.changeAmount > 0
      ? `<div class="row bold"><span>Troco</span><span>${fmtBrl(receipt.changeAmount)}</span></div>`
      : ''
  }

  ${
    receipt.nfceKey
      ? `<div class="divider"></div>
         <div class="center bold">CHAVE DE ACESSO NFC-e</div>
         <div class="nfce">${escapeHtml(receipt.nfceKey)}</div>`
      : `<div class="divider"></div><div class="center">VENDA REGISTRADA OFFLINE (AGUARDANDO SYNC)</div>`
  }

  <div class="divider"></div>
  <div class="center">Obrigado pela preferencia!</div>

  <script>
    window.addEventListener('load', function() {
      setTimeout(function() { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
