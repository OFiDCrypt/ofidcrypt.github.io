// Liquidity store: a stand-in card form for demo previews. Same exports as card-square.js.
// Nothing is charged and nothing typed here leaves the page; the real form is Square's own.

let host = null;

export async function mount(el) {
    host = el;
    el.innerHTML = `<div class="dev"><b>Demo card form</b>The real shop shows Square's secure card form here. Nothing typed below is sent anywhere.</div>
        <div class="coform">
            <label class="field wide-field">Card number<input value="4111 1111 1111 1111" inputmode="numeric" autocomplete="off"></label>
            <label class="field">Expiry<input value="12 / 29" autocomplete="off"></label>
            <label class="field">Security code<input value="111" inputmode="numeric" autocomplete="off"></label>
        </div>`;
}

export async function tokenize() {
    if (!host) throw new Error('Please enter your card details.');
    await new Promise((r) => setTimeout(r, 500));
    return { token: 'cnon:demo-' + Math.random().toString(36).slice(2, 12) };
}

export async function unmount() {
    if (host) host.innerHTML = '';
    host = null;
}
