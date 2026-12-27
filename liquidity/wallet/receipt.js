/* Liquidity wallet: a receipt's rows, written as text (never HTML), for every "done" sheet: a swap (modals.js showTxSuccess)
   and a redeemed code (redeem.js renderReceipt).

   fillReceipt(container, rows, { rowClass })
     rows: [{ label, value, href?, linkClass? }]; a row with href shows its value as a link that opens in a new tab.
     Each row is <div class=rowClass><span>label</span><span or a>value</span></div>; an empty value shows a dash. */

export function fillReceipt(container, rows, { rowClass = 'receipt-row' } = {}) {
  container.replaceChildren(...rows.map(({ label, value, href, linkClass }) => {
    const line = document.createElement('div');
    line.className = rowClass;
    const name = document.createElement('span');
    name.textContent = label;
    let shown;
    if (href) {
      shown = document.createElement('a');
      shown.href = href;
      shown.target = '_blank';
      shown.rel = 'noopener';
      if (linkClass) shown.className = linkClass;
    } else {
      shown = document.createElement('span');
    }
    shown.textContent = value || '—';
    line.append(name, shown);
    return line;
  }));
}

/* End of liquidity/wallet/receipt.js */
