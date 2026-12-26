/* Liquidity wallet: the collectible card on the Redeem sheet. It mirrors the gift code onto the card's plate
   as it is typed (13 slots in groups of 4, 4 and 5) and marks the card full once all 13 digits are in, which
   wallet.css turns into the card facing you with a solid edge. Layout only: it never reads or sends the code
   anywhere, and redeeming stays with liquidity/wallet/redeem.js.

   Exports: createRedeemCard({ card, plate, input }) -> { show(code) } */

// ---------- settings ----------

/** Slots per group on the plate: 4 + 4 + 5 = the 13 digits of a Giddy Key code. */
const GROUPS = [4, 4, 5];
const EMPTY = '•';

// ---------- the card ----------

/**
 * Wires the card to the code input. Typing (or any 'input' event) updates the plate; tapping the card focuses the input.
 * @param {{ card: HTMLElement, plate: HTMLElement, input: HTMLInputElement }} parts
 * @returns {{ show: (code: string) => void }}  show() redraws the plate for a code (used after the form is reset)
 */
export function createRedeemCard({ card, plate, input }) {
  // Build the slots once: <span><i>•</i>…</span> per group
  const slots = [];
  plate.replaceChildren(...GROUPS.map((n) => {
    const group = document.createElement('span');
    for (let i = 0; i < n; i += 1) {
      const slot = document.createElement('i');
      slot.textContent = EMPTY;
      slots.push(slot);
      group.append(slot);
    }
    return group;
  }));

  function show(code) {
    const digits = String(code ?? '').replace(/\D/g, '').slice(0, slots.length);
    slots.forEach((slot, i) => {
      const next = digits[i] ?? EMPTY;
      if (slot.textContent === next) return;
      slot.textContent = next;
      slot.classList.toggle('on', next !== EMPTY);
    });
    card.dataset.state = digits.length === slots.length ? 'full' : digits.length ? 'typing' : 'empty';
  }

  input.addEventListener('input', () => show(input.value));
  card.addEventListener('click', () => input.focus());
  show(input.value);
  return { show };
}
