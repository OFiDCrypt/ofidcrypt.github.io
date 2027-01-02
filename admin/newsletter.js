// admin.ofidcrypt.com/newsletter (Tokin, Jan 2 2027: "Build the admin button"): the owner sends the test copy of newsletter issue 1
// to one address. The account service checks everything again (owner only, one address, 5 an hour) and does the sending.
(function () {
  'use strict';
  const { $, status, api, confirmChange } = window.Admin;
  const call = api('/admin/api/newsletter', 'X-Newsletter-Panel');
  const ONE_ADDRESS = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[a-z]{2,}$/i;   // the same check as the server's

  async function send(event) {
    event.preventDefault();
    const to = $('to').value.trim();
    if (!ONE_ADDRESS.test(to)) { status('Type one email address.', 'bad'); $('to').focus(); return; }
    const ok = await confirmChange('Send the test copy?', `Issue 1 goes to ${to} only, marked [TEST]. Nothing goes to subscribers.`, 'Send');
    if (!ok) return;
    $('send').disabled = true;
    status('Sending…');
    try {
      await call('POST', '/test', { to });
      status(`Sent to ${to}. It can take a minute to arrive; check spam too.`, 'good');
    } catch (err) {
      status(err.message, 'bad');
    } finally {
      $('send').disabled = false;
    }
  }

  $('testForm').addEventListener('submit', send);
})();
// End of admin/newsletter.js
