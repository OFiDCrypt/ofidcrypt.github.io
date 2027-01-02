// Plain words for the staff roles (admin.giddys.ca/team and /activity): what each role is for and what each permission lets someone
// do. The roles and permissions themselves come from the account service (points-engine repo, account-service/src/staff/roles.js);
// a permission missing here is shown by its own name.
(function () {
  'use strict';
  const ROLES = {
    owner: { name: 'Owner', who: 'You. Everything, including money switches, tax numbers, real-transaction test pages and who gets in.' },
    admin: { name: 'Admin', who: 'A manager you trust. Runs the shop, players, content and testing. Can\u2019t change money guards, tax numbers or the team.' },
    editor: { name: 'Editor', who: 'Writes and reviews content: blog, reader ideas, builder levels and trivia. Saves drafts; an Admin or you publishes.' },
    support: { name: 'Support', who: 'Helps players and customers: players, orders and card gifts. Can ask for a refund but not give one.' },
    viewer: { name: 'Viewer', who: 'Looks and changes nothing. Good for an accountant or someone\u2019s first week.' },
  };
  const SCOPES = { giddys: 'Giddy\u2019s admin', ofidcrypt: 'OFiDCrypt admin', all: 'Both admins' };
  // [area, what it lets them do], in the order the Team page lists them
  const PERMS = {
    'orders.view': ['Shop', 'See orders'], 'orders.refund': ['Shop', 'Refund a card order'], 'orders.askRefund': ['Shop', 'Ask for a refund'], 'shop.switches': ['Shop', 'Change shop switches'],
    'giddy.view': ['Shop', 'See the GIDDY guards'], 'giddy.edit': ['Shop', 'Change the GIDDY pause point or cap'],
    'tax.view': ['Shop', 'See tax settings'], 'tax.edit': ['Shop', 'Change tax numbers and switches'],
    'cashlinks.view': ['Shop', 'See the cash links'], 'cashlinks.edit': ['Shop', 'Edit and save cash links'],
    'plans.view': ['Commerce', 'See the store plans'], 'plans.edit': ['Commerce', 'Change store plan prices'],
    'stores.view': ['Commerce', 'See the stores'], 'stores.grant': ['Commerce', 'Give or end a free Plus or Pro plan'],
    'concierge.view': ['Commerce', 'See Concierge requests'], 'concierge.review': ['Commerce', 'Ask, decline or mark a request as a test'],
    'concierge.offer': ['Commerce', 'Send a Concierge offer'],
    'players.view': ['Players', 'See players'], 'players.notes': ['Players', 'Add notes and flags'], 'players.export': ['Players', 'Export the player list'], 'players.remove': ['Players', 'Handle a removal request'],
    'gifts.view': ['Players', 'See card gifts'], 'gifts.send': ['Players', 'Send a card gift'], 'gifts.cancel': ['Players', 'Cancel a waiting gift'],
    'control.view': ['Games', 'See card and award settings'], 'control.edit': ['Games', 'Change cards and award wallets'],
    'levels.view': ['Games', 'See builder levels'], 'levels.decide': ['Games', 'Approve or decline a level'],
    'trivia.view': ['Games', 'See trivia'], 'trivia.write': ['Games', 'Write and edit quizzes'], 'trivia.settings': ['Games', 'Change trivia points and sign-up'],
    'blog.view': ['Content', 'See blog posts'], 'blog.write': ['Content', 'Write and save drafts'], 'blog.publish': ['Content', 'Approve and publish posts'],
    'newsletter.test': ['Content', 'Send a test newsletter'],
    'suggestions.view': ['Content', 'See reader ideas'], 'suggestions.decide': ['Content', 'Turn an idea into a draft or decline it'],
    'testing.view': ['Testing', 'See test settings'], 'testing.edit': ['Testing', 'Change test settings'],
    'testers.view': ['Testing', 'See testers'], 'testers.edit': ['Testing', 'Add or remove testers'],
    'testshop.view': ['Testing', 'See the test shop'], 'testshop.edit': ['Testing', 'Switch the test shop and edit products'],
    'carddist.view': ['Testing', 'See the card distribution preview'],
    'swaptest.use': ['Testing', 'Use the swap testbed'], 'redeemtest.use': ['Testing', 'Use the redeem test'],
    'status.view': ['System', 'See system status'], 'status.check': ['System', 'Run a Solscan check'],
    'team.view': ['System', 'See the team'], 'team.edit': ['System', 'Add, remove or change staff'],
    'activity.own': ['System', 'See their own changes'], 'activity.all': ['System', 'See everyone\u2019s changes'], 'activity.export': ['System', 'Export the activity log'],
    owner: ['Owner only', 'An owner-only action'],
  };
  const permWords = (p) => (PERMS[p] ? PERMS[p][1] : p);
  window.AdminStaff = { ROLES, SCOPES, PERMS, permWords };
})();
