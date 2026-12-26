/* giddys.ca/redeem: the page's form wired to the shared redeem module (liquidity/wallet/redeem.js),
   the same module the wallet page uses. Two ways: Redeem now (into a Solana wallet, through the
   giddy-key-swaps server) and Redeem in Kinnected (opens the code in the Kinnected app). */
import { redeemToWallet, kinnectedRedeemUrl, isGiftCode, renderReceipt, mountRedeemCheck } from './redeem.js';

const form = document.getElementById('redeem-form');
const codeInput = document.getElementById('linkId');
const walletInput = document.getElementById('wallet');
const redeemBtn = document.getElementById('btn');
const kinnectedBtn = document.getElementById('kinnected-btn');
const message = document.getElementById('result');
const modal = document.getElementById('redeem-success-modal');
// The reCAPTCHA box, shown only when the server asks for it (redeem.js mountRedeemCheck)
const check = mountRedeemCheck(document.getElementById('redeem-check'));

/** Shows a short note under the buttons; tone is 'error' or 'ok'. */
function say(text, tone) {
  message.textContent = text;
  message.className = `msg ${tone}`;
  message.hidden = !text;
}

// ---------- way 1: Redeem now ----------
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (redeemBtn.disabled) return;          // one request per press
  say('', 'ok');
  redeemBtn.disabled = true;
  redeemBtn.textContent = 'Redeeming...';

  const box = await check;
  if (box.required && !box.token()) {
    redeemBtn.disabled = false;
    redeemBtn.textContent = 'Redeem now';
    return say('Please tick the reCAPTCHA box first.', 'error');
  }
  const result = await redeemToWallet({ code: codeInput.value, wallet: walletInput.value, captchaToken: box.token() });
  box.reset();   // each answer works once

  redeemBtn.disabled = false;
  redeemBtn.textContent = 'Redeem now';
  if (!result.ok) return say(result.message, 'error');

  renderReceipt(document.getElementById('redeem-result-details'), result);
  const solscan = document.getElementById('redeem-solscan-link');
  solscan.href = result.solscanUrl || '#';
  solscan.hidden = !result.solscanUrl;
  modal.classList.add('show');
  modal.querySelector('.btn-primary').focus();
});

// ---------- way 2: Redeem in Kinnected ----------
kinnectedBtn.addEventListener('click', () => {
  const code = codeInput.value;
  if (!isGiftCode(code)) return say(code.trim() ? 'The code must be exactly 13 digits.' : 'Please enter a code.', 'error');
  say('Opening Kinnected...', 'ok');
  window.location.href = kinnectedRedeemUrl(code);
});

// ---------- success modal ----------
const closeModal = () => modal.classList.remove('show');
document.getElementById('redeem-close').addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
