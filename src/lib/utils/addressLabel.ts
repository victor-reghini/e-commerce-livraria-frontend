import type { Order } from '@/types/ecommerce';

/** Imprime uma etiqueta simples de endereço para colar no pacote (não é a etiqueta de postagem dos Correios). */
export function printAddressLabel(order: Order, storeName: string): void {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc || !frame.contentWindow) {
    frame.remove();
    return;
  }
  const style = doc.createElement('style');
  style.textContent =
    '@page{size:100mm 150mm;margin:6mm}body{font-family:Arial,sans-serif;color:#000}h2{font-size:11pt;margin:0 0 2mm}p{margin:0 0 2mm;font-size:12pt}.nome{font-size:16pt;font-weight:bold}section{border:1px solid #000;padding:4mm;margin-bottom:4mm}';
  doc.head.appendChild(style);
  const section = (title: string, lines: Array<[string, string?]>) => {
    const box = doc.createElement('section');
    const heading = doc.createElement('h2');
    heading.textContent = title;
    box.appendChild(heading);
    lines.forEach(([text, className]) => {
      const p = doc.createElement('p');
      p.textContent = text;
      if (className) p.className = className;
      box.appendChild(p);
    });
    doc.body.appendChild(box);
  };
  section('DESTINATÁRIO', [
    [order.customerName, 'nome'],
    [order.shippingAddressFormatted || ''],
    ...(order.customerPhone ? ([[`Tel.: ${order.customerPhone}`]] as Array<[string]>) : []),
  ]);
  section('REMETENTE', [[storeName], [`Pedido ${order.orderNumber}`]]);
  frame.contentWindow.addEventListener('afterprint', () => frame.remove());
  frame.contentWindow.focus();
  frame.contentWindow.print();
}
