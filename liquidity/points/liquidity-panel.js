/*!
 * Liquidity points panel: one drop-in file (plus liquidity-panel.css) that any
 * app adds to show the Giddy's points engine: connection, points and level,
 * linked apps, unlocks, leaderboards (this app's and the combined Giddy's
 * board, opt-in) and a share card. No libraries, no build step.
 *
 * Each app copies these two files into its own code (never loads them from the
 * engine), picks where to mount the panel, and keeps working when the engine
 * can't be reached: the panel then says Offline and shows the last saved points.
 *
 *   const panel = LiquidityPanel.mount(document.getElementById('points'), {
 *     engine: 'https://points-engine-production-7298f7d8.up.railway.app',
 *     app: 'trip-sheet',            // this app's name on the engine (X-App)
 *     client: 'web',                // 'web', 'ios' or 'android' (X-Client)
 *     device: 'iPhone browser',     // optional: a short plain word for this device on Linked apps (X-Device)
 *     tidyDays: 1,                  // optional: Remove unused links takes keys not used for this many days (1 to 90)
 *     // Optional:
 *     auth: { getToken: async () => accessTokenOrNull }, // the app owns sign-in; the panel never creates players or keeps keys
 *     storage: { get(k), set(k, v), remove(k) },          // default: localStorage (store apps: Capacitor Preferences)
 *     onChange: me => {},           // after every answer that changes the player (apply unlocked themes here)
 *     confirm: text => Promise<boolean>,                  // default: window.confirm
 *     sections: ['account', 'apps', 'unlocks', 'boards', 'share'],
 *     linkApps: [{ app: 'blinko', name: 'Giddy\u2019s Blinko', short: 'Blinko', open: (token, expiresAt) => {} }], // "Link <app>": the app hands the token over
 *     onSession: body => {},        // with auth: a link joined this app into another account; body has the new playerKey and tokens
 *     onAccountDeleted: () => {},   // the engine says this account was deleted (410): clear this app's own copy of its points and
 *                                   // anything waiting to be sent; the panel has already forgotten its key and shows a fresh start
 *   });
 *   panel.refresh(); panel.me(); panel.acceptLink(token); panel.withAccount(accountToken, confirm, { ask, newPlayer }); panel.destroy();
 *
 * Linking (engine routes /v1/link/token, /v1/link/preview, /v1/link/redeem, /v1/me/apps):
 *   - "Link <app>" makes a link token for that app and gives it to linkApps[].open, which opens the other app with it.
 *     Once that app is on this account (linked in either app, or signed in to the same account there), the button is greyed out
 *     and reads "<short> linked" (linkApps[].short, else the name; linkApps[].linkedText sets the whole label). The answer comes
 *     from the player kept in storage on the first draw, then from the engine (isLinked below), so it is right before the page shows.
 *     The token is never shown or typed. It joins the other app's account into this one, after that app shows a preview and the
 *     player confirms there.
 *   - panel.acceptLink(token) is the other end: it shows which account the token joins (name, "Account ending XXXX", apps, points)
 *     beside this app's own, and joins only on Link accounts (a second, stronger confirm when both accounts have progress).
 *   - The sign-in code (6 characters) only signs a new phone or an app with no points in to this account. It can be selected and
 *     copied, and the countdown updates without redrawing it.
 *   - Linked apps lists every way into the account, this app first, then by app, newest use first, each with where it is used
 *     (device word, site, inside another app) and when; Unlink (not for the app you are using); Remove unused links (POST /v1/me/apps/tidy).
 *   - "Link with a code from another app" (under each Link <app>; linkApps[].codeText sets other words; linkApps[].joinCode: false hides it) takes the 8-character join code that
 *     the other app shows (POST /v1/link/join). The engine shows whose account it is; on Add, that account and its points join this
 *     one, and the app that showed the code uses this account from then on. For an app on another phone or computer.
 */
(function (root) {
  'use strict';

  var VERSION = '0.1.0';
  var SECTIONS = ['account', 'apps', 'unlocks', 'boards', 'share'];
  var ACCOUNT_PAGE = 'https://www.ofidcrypt.com/pages/signup#player'; // where a named player changes their player name (Madden, Jan 2, 2027)

  // A guest (profile.guest, or guest on an account card): nobody has named it or signed in yet, so it shows as "Guest"
  // and never by the engine's made-up name.
  function shownName(c) {
    return c && c.guest ? 'Guest' : (c && c.name) || '';
  }
  function whoseAccount(c) {
    return c && c.guest ? 'the guest account' : shownName(c) + '\u2019s account';
  }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs)
      Object.keys(attrs).forEach(function (k) {
        if (k === 'text') n.textContent = attrs[k];
        else if (k === 'class') n.className = attrs[k];
        else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
      });
    (kids || []).forEach(function (c) {
      if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }
  var fmt = function (n) {
    return Number(n || 0).toLocaleString();
  };

  function localStore() {
    try {
      var t = '__lq_test';
      root.localStorage.setItem(t, '1');
      root.localStorage.removeItem(t);
      return {
        get: function (k) {
          return root.localStorage.getItem(k);
        },
        set: function (k, v) {
          root.localStorage.setItem(k, v);
        },
        remove: function (k) {
          root.localStorage.removeItem(k);
        },
      };
    } catch (e) {
      var m = {};
      return {
        get: function (k) {
          return k in m ? m[k] : null;
        },
        set: function (k, v) {
          m[k] = v;
        },
        remove: function (k) {
          delete m[k];
        },
      };
    }
  }

  function mount(target, opts) {
    if (!target) throw new Error('LiquidityPanel: no element to mount in');
    if (!opts || !opts.engine || !opts.app) throw new Error('LiquidityPanel: engine and app are needed');
    var base = String(opts.engine).replace(/\/+$/, '');
    var app = String(opts.app).toLowerCase();
    var client = opts.client || 'web';
    // Dec 23: a short plain word for this device on the Linked apps list (X-Device), such as "iPhone" or "Inside Trip Sheet"
    var deviceWord = /^[A-Za-z0-9 .()'-]{1,32}$/.test(String(opts.device || '')) ? String(opts.device) : '';
    var tidyDays = opts.tidyDays >= 1 && opts.tidyDays <= 90 ? Math.floor(opts.tidyDays) : 1;
    var store = opts.storage || localStore();
    var doFetch = opts.fetch || (root.fetch && root.fetch.bind(root));
    var confirmFn =
      opts.confirm ||
      function (t) {
        return Promise.resolve(root.confirm(t));
      };
    var sections = opts.sections || SECTIONS;
    var hostAuth = opts.auth && typeof opts.auth.getToken === 'function' ? opts.auth : null;
    var KEY = 'lq:' + app + ':account';
    var CACHE = 'lq:' + app + ':me';

    var state = {
      status: 'checking',
      me: null,
      catalog: null,
      apps: null,
      board: { id: app, period: 'week', data: null },
      code: null,
      codeTimer: null,
      busy: false,
      message: '',
      boardsKnown: true,
      shareKnown: true,
      alive: true,
      myApps: null,
      link: null,
      joinOpen: null,
    };
    var linkApps = (opts.linkApps || []).filter(function (a) {
      return a && a.app && typeof a.open === 'function';
    });
    var TOKEN = /^lt_[A-Za-z0-9_-]{43}$/;
    var access = null;

    try {
      state.me = JSON.parse(store.get(CACHE) || 'null');
    } catch (e) {
      state.me = null;
    }
    function saved() {
      try {
        return JSON.parse(store.get(KEY) || 'null');
      } catch (e) {
        return null;
      }
    }
    function save(acc) {
      if (acc) store.set(KEY, JSON.stringify(acc));
      else store.remove(KEY);
    }

    function call(method, path, body, retried) {
      return token()
        .then(function (t) {
          var headers = { 'X-App': app, 'X-Client': client };
          if (deviceWord) headers['X-Device'] = deviceWord;
          if (t) headers.Authorization = 'Bearer ' + t;
          if (body !== undefined) headers['Content-Type'] = 'application/json';
          return doFetch(base + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) });
        })
        .then(function (res) {
          return res.text().then(function (txt) {
            var data = null;
            try {
              data = txt ? JSON.parse(txt) : null;
            } catch (e) {
              data = null;
            }
            if (res.status === 410 && data && data.error && data.error.code === 'account_deleted') accountGone();
            if (res.status === 401 && !retried && !hostAuth && data && data.error && data.error.code === 'not_signed_in') {
              access = null;
              return call(method, path, body, true);
            }
            return { status: res.status, body: data };
          });
        });
    }

    // Own sign-in (only when the app doesn't pass auth): refresh token, then player key.
    // One sign-in at a time (Dec 28 wiring check): refresh() asks for the token four times at once, and each refresh token works
    // only once, so without this a cold start sent four refreshes, three failed and fell back to the player key (seven sign-in
    // calls and four sessions per start, which also used up the address's hourly sign-in count). Calls made together now wait for
    // the same answer, as liquidity/points/session.js and Blinko's engine host already do.
    var signing = null;
    function token() {
      if (hostAuth)
        return Promise.resolve(hostAuth.getToken()).catch(function () {
          return null;
        });
      if (access) return Promise.resolve(access);
      if (!signing)
        signing = signInNow().then(
          function (t) {
            signing = null;
            return t;
          },
          function (e) {
            signing = null;
            throw e;
          },
        );
      return signing;
    }
    function signInNow() {
      var acc = saved();
      if (!acc) return Promise.resolve(null);
      var post = function (path, b) {
        return doFetch(base + path, {
          method: 'POST',
          headers: { 'X-App': app, 'X-Client': client, 'Content-Type': 'application/json' },
          body: JSON.stringify(b),
        }).then(function (r) {
          return r.json().then(function (j) {
            return { status: r.status, body: j };
          });
        });
      };
      var p = acc.refreshToken ? post('/v1/auth/refresh', { refreshToken: acc.refreshToken }) : Promise.resolve({ status: 401 });
      return p
        .then(function (r) {
          if (r.status === 200) return r;
          return acc.playerKey ? post('/v1/auth/player-key', { playerKey: acc.playerKey }) : r;
        })
        .then(function (r) {
          if (r.status === 200) {
            access = r.body.accessToken;
            save({ playerKey: acc.playerKey, refreshToken: r.body.refreshToken || acc.refreshToken });
            return access;
          }
          var code = r.body && r.body.error && r.body.error.code;
          // The engine's per-network sign-in limit (429): say so, with the engine's words, instead of looking signed out or offline
          if (r.status === 429) state.message = errorText(r);
          if (code === 'account_deleted') accountGone();
          else if (code === 'bad_player_key') save(null);
          return null;
        });
    }
    /** The account was deleted on another device: forget it here, and let the app clear what it keeps (onAccountDeleted). */
    function accountGone() {
      access = null;
      save(null);
      state.me = null;
      try {
        store.remove(CACHE);
      } catch (e) {
        /* nothing cached */
      }
      if (typeof opts.onAccountDeleted === 'function') {
        try {
          opts.onAccountDeleted();
        } catch (e) {
          /* the app's own clean-up */
        }
      }
    }
    function keep(body) {
      if (body.accessToken) access = body.accessToken;
      var acc = saved() || {};
      save({ playerKey: body.playerKey || acc.playerKey, refreshToken: body.refreshToken || acc.refreshToken });
    }

    /**
     * The app's own sign-in carries the points (engine POST /v1/auth/account, with a 60-second token from the account service):
     * a phone with no points account signs in to the account's (and keeps a key for it), one whose points are already the account's
     * just adds the sign-in, and one with its own points answers { ok: false, preview } for the app to ask; send confirm: true (with a
     * new token) to bring this phone's points in. Resolves { ok, preview, code }.
     */
    // more: { ask: true } has the engine answer code 'no_points_player' (askFirst) instead of starting this account on a player
    // with no points; the app then asks "Already have Giddy's points on another phone?" and calls again with { ask: true,
    // newPlayer: true } once the person chooses to start new here (or redeems a sign-in code from the other phone first).
    function withAccount(accountToken, confirm, more) {
      if (hostAuth) return Promise.resolve({ ok: false, code: 'host_auth' });
      var body = { token: accountToken };
      if (confirm) body.confirm = true;
      if (more && more.ask) body.ask = true;
      if (more && more.newPlayer) body.newPlayer = true;
      return call('POST', '/v1/auth/account', body).then(function (r) {
        if (r.status === 200) {
          keep(r.body);
          if (r.body.me) setMe(r.body.me);
          return refresh().then(function () {
            return { ok: true, merged: !!(r.body.account && r.body.account.merged) };
          });
        }
        var e = r.body && r.body.error;
        return { ok: false, code: (e && e.code) || 'http_' + r.status, preview: (e && e.preview) || null };
      });
    }

    function setMe(me) {
      state.me = me;
      try {
        store.set(CACHE, JSON.stringify(me));
      } catch (e) {
        /* storage full: fine */
      }
      if (opts.onChange)
        try {
          opts.onChange(me);
        } catch (e) {
          /* the app's own error */
        }
    }

    function refresh() {
      state.status = state.status === 'online' ? 'online' : 'checking';
      render();
      return doFetch(base + '/health')
        .then(function (r) {
          state.status = r.ok ? 'online' : 'offline';
        })
        .catch(function () {
          state.status = 'offline';
        })
        .then(function () {
          if (state.status !== 'online') return null;
          return Promise.all([
            token().then(function (t) {
              return t ? call('GET', '/v1/me') : { status: 0 };
            }),
            call('GET', '/v1/catalog'),
            call('GET', '/v1/apps').catch(function () {
              return { status: 0 };
            }),
            token()
              .then(function (t) {
                return t ? call('GET', '/v1/me/apps') : { status: 0 };
              })
              .catch(function () {
                return { status: 0 };
              }),
          ]).then(function (r) {
            if (r[0].status === 200) setMe(r[0].body);
            else if (!saved() && !hostAuth) {
              state.me = null;
              store.remove(CACHE);
            }
            state.myApps = r[3].status === 200 && r[3].body && Array.isArray(r[3].body.apps) ? r[3].body.apps : null;
            if (r[1].status === 200) state.catalog = r[1].body;
            if (r[2].status === 200) state.apps = r[2].body.apps;
            return loadBoard();
          });
        })
        .catch(function () {
          state.status = 'offline';
        })
        .then(render);
    }

    function loadBoard() {
      if (sections.indexOf('boards') < 0) return null;
      return call('GET', '/v1/leaderboards/' + encodeURIComponent(state.board.id) + '?period=' + state.board.period + '&limit=10').then(
        function (r) {
          // Only an answer for this app's own board says whether it has one (Dec 28 wiring check: an app with no board of its own,
          // such as giddys-shop, fell back to the combined board, whose answer turned its own chip back on, so the chip came back
          // after every refresh and each refresh asked for the missing board again)
          if (r.status === 200) {
            state.board.data = r.body;
            if (state.board.id === app) state.boardsKnown = true;
          } else if (r.status === 404 && state.board.id !== 'giddys') {
            state.board.data = null;
            state.boardsKnown = false;
          } else state.board.data = null;
        },
      );
    }

    function act(fn) {
      if (state.busy) return;
      state.busy = true;
      state.message = '';
      render();
      Promise.resolve()
        .then(fn)
        .catch(function () {
          state.message = 'Could not reach the points server. Try again when you have signal.';
        })
        .then(function () {
          state.busy = false;
          render();
        });
    }
    function errorText(r) {
      return (r.body && r.body.error && r.body.error.message) || 'Something went wrong (' + r.status + ')';
    }

    function playForPoints() {
      act(function () {
        return call('POST', '/v1/players', {}).then(function (r) {
          if (r.status !== 201) {
            state.message = errorText(r);
            return null;
          }
          keep(r.body);
          setMe(r.body.me);
          return refresh();
        });
      });
    }
    function redeemCode(code) {
      act(function () {
        return call('POST', '/v1/link/redeem', { code: code }).then(function (r) {
          if (r.status !== 200) {
            state.message = r.status === 400 ? 'That code is wrong, used or older than 10 minutes.' : errorText(r);
            return null;
          }
          keep(r.body);
          setMe(r.body.me);
          state.clearInputs = true;
          state.message = r.body.merged
            ? 'Linked. Your points from both apps are together now.'
            : 'Signed in. This app now uses the account the code came from.';
          return refresh();
        });
      });
    }
    function makeCode() {
      act(function () {
        return call('POST', '/v1/link/code').then(function (r) {
          if (r.status !== 201) {
            state.message = errorText(r);
            return;
          }
          state.code = r.body;
          clearInterval(state.codeTimer);
          // Only the countdown changes each second: the code itself is not redrawn, so a selection on it stays put.
          state.codeTimer = setInterval(function () {
            if (!state.alive || !state.code || Date.parse(state.code.expiresAt) <= Date.now()) {
              clearInterval(state.codeTimer);
              state.code = null;
              render();
              return;
            }
            var t = box.querySelector('.lq-code-left');
            if (t) t.textContent = codeLeft();
          }, 1000);
        });
      });
    }
    function codeLeft() {
      var left = state.code ? Math.max(0, Math.round((Date.parse(state.code.expiresAt) - Date.now()) / 1000)) : 0;
      return Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    }

    // Copy the sign-in code: the clipboard when the browser allows it, otherwise the selected text. Screen readers hear "Code copied".
    function copyCode(btn, textEl) {
      var code = state.code && state.code.code;
      if (!code) return;
      var done = function (ok) {
        say(ok ? 'Code copied' : 'Select the code and copy it');
        if (ok && btn) {
          btn.textContent = 'Copied';
          setTimeout(function () {
            if (btn.isConnected) btn.textContent = 'Copy';
          }, 2000);
        }
      };
      var bySelection = function () {
        try {
          var sel = root.getSelection && root.getSelection();
          var range = document.createRange();
          range.selectNodeContents(textEl);
          sel.removeAllRanges();
          sel.addRange(range);
          done(!!(document.execCommand && document.execCommand('copy')));
        } catch (e) {
          done(false);
        }
      };
      if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText)
        root.navigator.clipboard.writeText(code).then(function () {
          done(true);
        }, bySelection);
      else bySelection();
    }

    // ---------- linking apps with link tokens ----------
    function nameOf(id) {
      return appName(id);
    }
    function deviceOf(row) {
      return row.client === 'ios' ? 'iPhone or iPad' : row.client === 'android' ? 'Android' : 'web';
    }
    /* Jan 1: a sign-in row (email account, Google, ...) is how the account signs in, not one app's key. It shows by its kind and has
       no Unlink: the engine refuses it (409 sign_in_method) since unlinking it once moved Tokin's email to a new, empty account.
       Rows from an older engine have no signIn field: the provider tells. Same rule as Blinko's src/linkFlow.js. */
    function isSignIn(row) {
      return row.signIn === true || (!!row.provider && row.provider !== 'player-key');
    }
    function signInName(row) {
      return (
        { account: 'Email sign-in', email: 'Email sign-in', google: 'Google sign-in', apple: 'Apple sign-in' }[row.provider] || 'Sign-in'
      );
    }
    /* Dec 23: where a link is used and when, on the line under its name: the device word, the site, "inside" another app, last use */
    var DAY = 86400000;
    function whenOf(row) {
      var t = Date.parse(row.lastUsedAt || row.linkedAt || '');
      if (!t) return '';
      var d = new Date(t),
        n = new Date(),
        days = Math.floor(
          (new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / DAY,
        );
      var on = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      return row.lastUsedAt
        ? days <= 0
          ? 'used today'
          : days === 1
            ? 'used yesterday'
            : 'last used ' + on
        : 'added ' + on + ', not used since';
    }
    function whereOf(row) {
      var bits = [];
      if (row.device) bits.push(row.device);
      if (row.inside) {
        var p = (state.myApps || []).filter(function (x) {
          return x.id === row.inside;
        })[0];
        bits.push('inside ' + (p ? nameOf(p.app) : 'another app'));
      }
      if (row.place) bits.push(row.place);
      if (!bits.length) bits.push(deviceOf(row));
      return bits.join(' \u00b7 ');
    }
    function usedAt(row) {
      return Date.parse(row.lastUsedAt || row.linkedAt || '') || 0;
    }
    /* links the tidy would remove: keys (not sign-in methods), not this one, not used for tidyDays */
    function unusedRows() {
      var cut = Date.now() - tidyDays * DAY;
      return (state.myApps || []).filter(function (a) {
        return !a.current && a.provider === 'player-key' && usedAt(a) < cut;
      });
    }
    function tidyApps() {
      var n = unusedRows().length;
      if (!n) return;
      confirmFn(
        'Remove ' +
          n +
          ' link' +
          (n > 1 ? 's' : '') +
          ' not used ' +
          (tidyDays === 1 ? 'since yesterday' : 'for ' + tidyDays + ' days') +
          '? A phone or browser that still uses one will need to sign in again. Your points and unlocks stay on this account.',
      ).then(function (yes) {
        if (!yes) return;
        act(function () {
          return call('POST', '/v1/me/apps/tidy', { days: tidyDays }).then(function (r) {
            if (r.status !== 200) {
              state.message = errorText(r);
              return null;
            }
            state.myApps = r.body.apps || state.myApps;
            if (r.body.me) setMe(r.body.me);
            state.message = r.body.removed
              ? 'Removed ' + r.body.removed + ' unused link' + (r.body.removed > 1 ? 's' : '') + '.'
              : 'Nothing to remove.';
            return null;
          });
        });
      });
    }

    /**
     * Dec 27 (Madden): is <appId> already on this account? Every way into the account is an identity with its app's name: a link
     * from either side, a sign-in code, or the same email account signed in there. The fresh Linked apps list (GET /v1/me/apps)
     * answers once it has loaded; until then me.apps (GET /v1/me, kept in storage as lq:<app>:me) answers on the very first draw,
     * so a returning player never sees "Link <app>" flash before it turns into "<app> linked".
     */
    function isLinked(appId) {
      var rows = state.myApps || (state.me && state.me.apps) || [];
      return rows.some(function (r) {
        return r && r.app === appId;
      });
    }
    /** The label of a link button that has nothing left to do: "Blinko linked". */
    function linkedLabel(t) {
      return t.linkedText || (t.short || t.name || nameOf(t.app)) + ' linked';
    }

    /** "Link <app>": make a token for that app and let the app open it there. The token is never shown. */
    function linkApp(target) {
      act(function () {
        return call('POST', '/v1/link/token', { for: target.app }).then(function (r) {
          if (r.status !== 201 || !r.body || !TOKEN.test(r.body.token || '')) {
            state.message = r.status === 429 ? 'Too many links in the last hour. Try again later.' : errorText(r);
            return;
          }
          state.message = 'Opening ' + (target.name || nameOf(target.app)) + '. Confirm the link there within 5 minutes.';
          try {
            target.open(r.body.token, r.body.expiresAt);
          } catch (e) {
            state.message = 'Could not open ' + (target.name || nameOf(target.app)) + '.';
          }
        });
      });
    }

    function linkError(r) {
      var code = r.body && r.body.error && r.body.error.code;
      if (code === 'bad_link_token') return 'This link has expired or was already used. Make a new one in the other app.';
      if (code === 'link_token_claimed')
        return 'This link was already opened on another account, so it can\u2019t be used here. Make a new one.';
      if (code === 'wrong_app') return 'This link was made for another app.';
      if (code === 'rate_limited') return 'Too many tries. Wait a few minutes, then make a new link.';
      if (code === 'bad_join_code') return 'That code is wrong, used or expired. Make a new one in the other app.';
      if (code === 'join_code_claimed') return 'That code was already typed on another account. Make a new one.';
      return errorText(r);
    }

    /**
     * The other end of "Link <app>": show what the token joins and wait for the player's yes. Resolves true once linked.
     * Without an account in this app yet, one is started first (it is empty, so nothing moves from it).
     */
    function acceptLink(tok) {
      if (state.link && state.link.resolve) state.link.resolve(false);
      state.link = null;
      if (!TOKEN.test(String(tok || ''))) {
        state.message = 'That link isn\u2019t complete. Make a new one in the other app.';
        render();
        return Promise.resolve(false);
      }
      return new Promise(function (resolve) {
        act(function () {
          return token()
            .then(function (t) {
              if (t) return true;
              if (hostAuth) {
                state.message = 'Start an account in this app first, then open the link again.';
                return false;
              }
              return call('POST', '/v1/players', {}).then(function (r) {
                if (r.status !== 201) {
                  state.message = errorText(r);
                  return false;
                }
                keep(r.body);
                setMe(r.body.me);
                return true;
              });
            })
            .then(function (ok) {
              if (!ok) {
                resolve(false);
                return null;
              }
              return call('POST', '/v1/link/preview', { token: tok }).then(function (r) {
                if (r.status !== 200) {
                  state.message = linkError(r);
                  resolve(false);
                  return;
                }
                state.link = { token: tok, preview: r.body.preview, step: 1, resolve: resolve };
              });
            })
            .catch(function (e) {
              resolve(false);
              throw e;
            });
        });
      });
    }

    function endLink(ok, message) {
      var l = state.link;
      state.link = null;
      state.message = message || '';
      if (l && l.resolve) l.resolve(ok);
    }

    function confirmLink(mergeOk) {
      var l = state.link;
      if (!l) return;
      if (l.preview.alreadyLinked) {
        endLink(true, 'This app is already on that account.');
        render();
        return;
      }
      if (l.preview.needsMergeConfirm && !mergeOk) {
        l.step = 2;
        render();
        return;
      }
      act(function () {
        var body = { token: l.token, confirm: true };
        if (mergeOk) body.mergeConfirm = true;
        return call('POST', '/v1/link/redeem', body).then(function (r) {
          if (r.status === 409 && r.body && r.body.error && r.body.error.code === 'merge_confirm_needed') {
            l.preview = r.body.error.preview || l.preview;
            l.step = 2;
            return null;
          }
          if (r.status !== 200) {
            endLink(false, linkError(r));
            return null;
          }
          if (hostAuth) {
            if (opts.onSession)
              try {
                opts.onSession(r.body);
              } catch (e) {
                /* the app's own error */
              }
          } else keep(r.body);
          if (r.body.me) setMe(r.body.me);
          endLink(true, 'Linked. Points from both apps now add up in one account.');
          return refresh();
        });
      });
    }

    function cancelLink() {
      endLink(false, 'Not linked. Nothing changed.');
      render();
    }

    /**
     * A join code typed here (shown in the other app, e.g. Blinko's SHOW A CODE FOR TRIP SHEET): the other way round from a link.
     * The engine shows whose account it is; on yes, that account and its points join this one, and the app that showed it moves along.
     */
    function joinWithCode(raw, from) {
      var c = String(raw || '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
      if (c.length !== 8) {
        state.message = 'Codes from ' + nameOf(from) + ' have 8 letters and numbers.';
        render();
        return;
      }
      act(function () {
        return call('POST', '/v1/link/join', { code: c }).then(function (r) {
          var e = r.body && r.body.error;
          if (r.status === 409 && e && e.code === 'confirm_needed' && e.preview) {
            state.joinOpen = null;
            state.link = { join: true, code: c, preview: e.preview, step: 1 };
            return;
          }
          state.message = linkError(r);
        });
      });
    }

    function confirmJoin(mergeOk) {
      var l = state.link;
      if (!l) return;
      if (l.preview.alreadyLinked) {
        endLink(true, 'That app is already on this account.');
        render();
        return;
      }
      if (l.preview.needsMergeConfirm && !mergeOk) {
        l.step = 2;
        render();
        return;
      }
      act(function () {
        var body = { code: l.code, confirm: true };
        if (mergeOk) body.mergeConfirm = true;
        return call('POST', '/v1/link/join', body).then(function (r) {
          if (r.status === 409 && r.body && r.body.error && r.body.error.code === 'merge_confirm_needed') {
            l.preview = r.body.error.preview || l.preview;
            l.step = 2;
            return null;
          }
          if (r.status !== 200) {
            endLink(false, linkError(r));
            return null;
          }
          if (r.body.me) setMe(r.body.me);
          endLink(
            true,
            'Linked. ' + nameOf(l.preview.fromApp) + '\u2019s points are in this account now, and it uses this account from now on.',
          );
          return refresh();
        });
      });
    }

    function unlinkApp(row) {
      if (isSignIn(row)) return; /* never offered (see isSignIn) */
      var what = nameOf(row.app) + ' (' + deviceOf(row) + ')';
      confirmFn('Unlink ' + what + '? It starts again as a new, empty account. Your points and unlocks stay on this account.').then(
        function (yes) {
          if (!yes) return;
          act(function () {
            return call('DELETE', '/v1/me/apps/' + encodeURIComponent(row.id)).then(function (r) {
              if (r.status !== 200) {
                state.message = errorText(r);
                return null;
              }
              state.myApps = r.body.apps || state.myApps;
              if (r.body.me) setMe(r.body.me);
              state.message = what + ' is unlinked.';
              return null;
            });
          });
        },
      );
    }

    function unlock(item) {
      var have = state.me ? state.me.profile.points : 0;
      if (have < item.price) {
        state.message = 'You need ' + fmt(item.price - have) + ' more points for ' + item.name + '.';
        render();
        return;
      }
      confirmFn('Spend ' + fmt(item.price) + ' points on ' + item.name + '? It opens in every Giddy\u2019s app.').then(function (yes) {
        if (!yes) return;
        act(function () {
          return call('POST', '/v1/unlocks', { id: item.id }).then(function (r) {
            if (r.status === 402) {
              state.message = 'You need ' + fmt(r.body.error.price - r.body.error.points) + ' more points.';
              return null;
            }
            if (r.status !== 200 && r.status !== 201) {
              state.message = errorText(r);
              return null;
            }
            setMe(r.body.me);
            state.message = item.name + ' is unlocked.';
            if (opts.onUnlock)
              try {
                opts.onUnlock(item.id, r.body.me);
              } catch (e) {
                /* app's error */
              }
            return refresh();
          });
        });
      });
    }
    function setBoards(on, name) {
      act(function () {
        var body = { onLeaderboards: on };
        // A guest picks a name before it shows on the leaderboards, so its made-up name never goes on a board.
        if (on && state.me.profile.guest && !name) {
          state.message = 'Pick a name for the leaderboards first.';
          return Promise.resolve(null);
        }
        if (name && name !== state.me.profile.name) body.name = name;
        return call('PATCH', '/v1/me', body).then(function (r) {
          if (r.status !== 200) {
            state.message = errorText(r);
            return null;
          }
          setMe(r.body);
          return loadBoard();
        });
      });
    }
    function share() {
      act(function () {
        return call('GET', '/v1/me/share-card?board=' + encodeURIComponent(state.board.id) + '&period=' + state.board.period).then(
          function (r) {
            if (r.status === 404) {
              state.shareKnown = false;
              return;
            }
            if (r.status !== 200) {
              state.message = errorText(r);
              return;
            }
            var c = r.body;
            var text = c.rank
              ? c.name +
                ' is #' +
                c.rank +
                ' on the ' +
                c.board +
                ' board this ' +
                (c.period === 'week' ? 'week' : 'season') +
                ' with ' +
                fmt(c.points) +
                ' points.'
              : c.name + ' is level ' + c.level + ' in Giddy\u2019s apps.';
            var show = function () {
              state.message = text;
            };
            var copy = function () {
              if (!(root.navigator && root.navigator.clipboard)) return show();
              return root.navigator.clipboard.writeText(text).then(function () {
                state.message = 'Copied: ' + text;
              }, show);
            };
            if (root.navigator && root.navigator.share)
              return root.navigator.share({ title: 'Giddy\u2019s points', text: text }).catch(function (e) {
                if (!e || e.name !== 'AbortError') return copy();
              });
            return copy();
          },
        );
      });
    }

    // ---------- drawing ----------
    var box = el('section', { class: 'lq-panel', 'aria-label': 'Giddy\u2019s points' });
    target.appendChild(box);
    // Kept outside the redrawn part, so a short "Code copied" is read out by screen readers.
    var live = el('span', { class: 'lq-sr', role: 'status', 'aria-live': 'polite' });
    target.appendChild(live);
    function say(text) {
      live.textContent = '';
      setTimeout(function () {
        live.textContent = text;
      }, 30);
    }

    function statusBadge() {
      var s = state.status;
      return el('span', { class: 'lq-status lq-' + s, role: 'status' }, [
        el('span', { class: 'lq-dot', 'aria-hidden': 'true' }),
        s === 'online' ? 'Online' : s === 'offline' ? 'Offline' : 'Checking',
      ]);
    }
    function appName(id) {
      var a = (state.apps || []).filter(function (x) {
        return x.id === id;
      })[0];
      return a ? a.name : id === 'blinko' ? 'Giddy\u2019s Blinko' : id === 'trip-sheet' ? 'Trip Sheet' : id;
    }

    function accountCard() {
      var me = state.me;
      var off = state.status !== 'online';
      if (!me) {
        if (hostAuth) return el('div', { class: 'lq-card' }, [el('p', { class: 'lq-muted', text: 'Sign in to collect points.' })]);
        var input = el('input', {
          class: 'lq-input',
          placeholder: 'Code from another app',
          maxlength: '8',
          autocapitalize: 'characters',
          'aria-label': 'Code from another app',
        });
        return el('div', { class: 'lq-card' }, [
          el('p', { text: 'Collect points here and spend them in every Giddy\u2019s app.' }),
          el('button', { class: 'lq-btn lq-primary', disabled: off || state.busy, onclick: playForPoints, text: 'Play for points' }),
          el('div', { class: 'lq-row' }, [
            input,
            el('button', {
              class: 'lq-btn',
              disabled: off || state.busy,
              onclick: function () {
                if (input.value.trim()) redeemCode(input.value.trim());
              },
              text: 'Use code',
            }),
          ]),
        ]);
      }
      var p = me.profile;
      var lv = me.level || {};
      var pct = lv.next ? Math.max(0, Math.min(100, Math.round((100 * (me.lifetimePoints - lv.from)) / (lv.next - lv.from)))) : 100;
      return el('div', { class: 'lq-card' }, [
        el('div', { class: 'lq-row lq-between' }, [
          el('strong', { class: 'lq-name', text: shownName(p) }),
          el('span', { class: 'lq-level', text: 'Level ' + p.level }),
        ]),
        el('div', { class: 'lq-points' }, [el('span', { class: 'lq-big', text: fmt(p.points) }), ' points']),
        el(
          'div',
          {
            class: 'lq-bar',
            role: 'progressbar',
            'aria-valuenow': String(pct),
            'aria-valuemin': '0',
            'aria-valuemax': '100',
            'aria-label': 'Progress to the next level',
          },
          [el('span', { style: 'width:' + pct + '%' })],
        ),
        lv.next ? el('p', { class: 'lq-muted', text: fmt(lv.next - me.lifetimePoints) + ' points to level ' + (p.level + 1) }) : null,
        off ? el('p', { class: 'lq-muted', text: 'Offline: showing your last saved points.' }) : null,
        p.guest && !off && !state.nameLater ? nameStep() : null,
      ]);
    }

    /** A guest picks a name first. The leaderboard switch starts on; playing never depends on it, and it can be turned off later. */
    function nameStep() {
      var input = el('input', {
        class: 'lq-input',
        placeholder: 'Nickname',
        maxlength: '20',
        autocomplete: 'off',
        'aria-label': 'Player name',
      });
      var boards = el('input', { type: 'checkbox', checked: true });
      var save = function () {
        var name = input.value.trim();
        if (!name) {
          state.message = 'Type a nickname first.';
          render();
          return;
        }
        act(function () {
          return call('PATCH', '/v1/me', { name: name, onLeaderboards: !!boards.checked }).then(function (r) {
            if (r.status !== 200) {
              state.message = errorText(r);
              return null;
            }
            setMe(r.body);
            state.message = '';
            return sections.indexOf('boards') >= 0 ? loadBoard() : null;
          });
        });
      };
      return el('div', { class: 'lq-optin lq-name-step' }, [
        el('p', {}, [el('strong', { text: 'Pick a player name' })]),
        el('p', { class: 'lq-muted', text: 'Use a nickname, not your real name. Until then you show as Guest.' }),
        el('div', { class: 'lq-row' }, [input]),
        el('label', { class: 'lq-switch lq-row' }, [boards, ' Show me on the leaderboards']),
        el('p', { class: 'lq-muted', text: 'You can turn this off any time under Leaderboards.' }),
        el('div', { class: 'lq-row' }, [
          el('button', { class: 'lq-btn lq-primary', disabled: state.busy, onclick: save, text: 'Save name' }),
          el('button', {
            class: 'lq-link',
            disabled: state.busy,
            onclick: function () {
              state.nameLater = true;
              state.message = '';
              render();
            },
            text: 'Not now',
          }),
        ]),
      ]);
    }

    function appsCard() {
      if (!state.me) return null;
      var off = state.status !== 'online' || state.busy;
      var code = state.code;
      var input = el('input', {
        class: 'lq-input',
        placeholder: 'Code from another app',
        maxlength: '8',
        autocapitalize: 'characters',
        'aria-label': 'Code from another app',
      });
      var rows = state.myApps;
      var list;
      if (rows && rows.length) {
        /* Dec 23: this app first, then grouped by app, the most recently used first in each */
        rows = rows.slice().sort(function (x, y) {
          return (
            (y.current ? 1 : 0) - (x.current ? 1 : 0) || String(nameOf(x.app)).localeCompare(String(nameOf(y.app))) || usedAt(y) - usedAt(x)
          );
        });
        var unused = unusedRows().length;
        list = el('div', null, [
          el(
            'ul',
            { class: 'lq-apps' },
            rows.map(function (a) {
              var signIn = isSignIn(a);
              var where = signIn ? (a.app ? 'first used in ' + (a.appName || nameOf(a.app)) : '') : whereOf(a);
              return el('li', { class: 'lq-app' }, [
                el('span', { class: 'lq-app-name' }, [
                  el('b', { text: signIn ? signInName(a) : a.appName || nameOf(a.app) }),
                  el('br'),
                  el('span', { class: 'lq-muted', text: [where, whenOf(a)].filter(Boolean).join(', ') }),
                ]),
                a.current
                  ? el('span', { class: 'lq-tag', text: 'This app' })
                  : signIn
                    ? el('span', { class: 'lq-tag', text: 'Stays' })
                    : el('button', {
                        class: 'lq-btn lq-small',
                        disabled: off,
                        onclick: function () {
                          unlinkApp(a);
                        },
                        'aria-label': 'Unlink ' + nameOf(a.app) + ' (' + deviceOf(a) + ')',
                        text: 'Unlink',
                      }),
              ]);
            }),
          ),
          unused
            ? el('button', {
                class: 'lq-btn lq-small',
                disabled: off,
                onclick: tidyApps,
                text: 'Remove ' + unused + ' unused link' + (unused > 1 ? 's' : ''),
              })
            : null,
        ]);
      } else {
        var seen = {};
        var names = [];
        (state.me.apps || []).forEach(function (a) {
          if (a.app && !seen[a.app]) {
            seen[a.app] = 1;
            names.push(nameOf(a.app));
          }
        });
        list = el(
          'div',
          { class: 'lq-chips' },
          names.map(function (n) {
            return el('span', { class: 'lq-chip', text: n });
          }),
        );
      }
      var codeBox = null;
      if (code) {
        var text = el('span', { class: 'lq-big lq-sel', text: code.code, 'aria-label': 'Sign-in code ' + code.code.split('').join(' ') });
        var copy = el('button', {
          class: 'lq-btn lq-copy',
          onclick: function () {
            copyCode(copy, text);
          },
          text: 'Copy',
        });
        codeBox = el('div', { class: 'lq-code' }, [
          el('div', { class: 'lq-code-row' }, [text, copy]),
          el('p', { class: 'lq-muted' }, [
            'Type it in your other phone or app within ',
            el('span', { class: 'lq-code-left', text: codeLeft() }),
            '. It signs that app in to this account.',
          ]),
          el('p', { class: 'lq-muted', text: 'Only type it into your own app. Don\u2019t send it to anyone.' }),
        ]);
      }
      return el('div', { class: 'lq-card' }, [
        el('h3', { text: 'Linked apps' }),
        list,
        linkApps.length
          ? el(
              'div',
              { class: 'lq-link-apps' },
              linkApps.map(function (t) {
                var nm = t.name || nameOf(t.app);
                // Already on this account: the same button, greyed out and saying so (it stays in place, so nothing below moves)
                var linked = isLinked(t.app);
                var kids = [
                  linked
                    ? el('button', {
                        class: 'lq-btn lq-primary lq-linked',
                        type: 'button',
                        disabled: true,
                        'aria-disabled': 'true',
                        text: linkedLabel(t),
                      })
                    : el('button', {
                        class: 'lq-btn lq-primary',
                        type: 'button',
                        disabled: off,
                        onclick: function () {
                          linkApp(t);
                        },
                        text: 'Link ' + nm,
                      }),
                ];
                if (t.joinCode !== false) {
                  if (state.joinOpen === t.app) {
                    var jin = el('input', {
                      class: 'lq-input',
                      placeholder: 'Code from ' + nm,
                      maxlength: '9',
                      autocapitalize: 'characters',
                      autocomplete: 'off',
                      'aria-label': 'Code from ' + nm,
                    });
                    kids.push(
                      el('div', { class: 'lq-row' }, [
                        jin,
                        el('button', {
                          class: 'lq-btn',
                          disabled: off,
                          onclick: function () {
                            joinWithCode(jin.value, t.app);
                          },
                          text: 'Use code',
                        }),
                      ]),
                    );
                    kids.push(
                      el('p', {
                        class: 'lq-muted',
                        text:
                          'In ' +
                          nm +
                          ', open Link apps and tap Show a code for ' +
                          appName(app) +
                          '. That ' +
                          nm +
                          ' and its points join this account.',
                      }),
                    );
                    setTimeout(function () {
                      try {
                        jin.focus();
                      } catch (e) {
                        /* not focusable */
                      }
                    }, 0);
                  } else
                    kids.push(
                      el('button', {
                        class: 'lq-link',
                        disabled: off,
                        onclick: function () {
                          state.joinOpen = t.app;
                          state.message = '';
                          render();
                        },
                        text: t.codeText || 'Link with a code from another app',
                      }),
                    ); // Dec 29 (Madden, "Go with that"): the same words in every app
                }
                return el('div', { class: 'lq-link-app' }, kids);
              }),
            )
          : null,
        codeBox ||
          el('button', { class: 'lq-btn', disabled: off || (!!hostAuth && !state.me), onclick: makeCode, text: 'Show a sign-in code' }),
        hostAuth
          ? null
          : el('div', { class: 'lq-row' }, [
              input,
              el('button', {
                class: 'lq-btn',
                disabled: off,
                onclick: function () {
                  if (input.value.trim()) redeemCode(input.value.trim());
                },
                text: 'Use code',
              }),
            ]),
      ]);
    }

    /** One account on the link confirm: name, "Account ending XXXX", apps, points. */
    function accountBox(label, a) {
      return el('div', { class: 'lq-acct' }, [
        el('p', { class: 'lq-muted lq-acct-label', text: label }),
        el('strong', { class: 'lq-name', text: shownName(a) }),
        el('p', { class: 'lq-muted', text: 'Account ending ' + a.ending }),
        el('p', { class: 'lq-acct-apps', text: (a.apps || []).map(nameOf).join(', ') || 'No apps yet' }),
        el('p', { class: 'lq-acct-pts' }, [el('b', { text: fmt(a.points) }), ' points']),
      ]);
    }

    /** The confirm screen for an incoming link: nothing joins until Link accounts (and Move N points when both have progress). */
    function linkCard() {
      var l = state.link;
      if (!l) return null;
      if (l.join) return joinCard(l);
      var pv = l.preview;
      var from = nameOf(pv.fromApp);
      var cancel = el('button', { class: 'lq-link', disabled: state.busy, onclick: cancelLink, text: 'Cancel' });
      if (pv.alreadyLinked) {
        return el('div', { class: 'lq-card lq-linking', role: 'region', 'aria-label': 'Link accounts' }, [
          el('h3', { text: 'Already linked' }),
          el('p', { text: 'This app is already on ' + whoseAccount(pv.account) + ' (ending ' + pv.account.ending + ').' }),
          el('button', {
            class: 'lq-btn lq-primary',
            onclick: function () {
              confirmLink(false);
            },
            text: 'OK',
          }),
        ]);
      }
      if (l.step === 2) {
        return el('div', { class: 'lq-card lq-linking', role: 'region', 'aria-label': 'Link accounts' }, [
          el('h3', { text: 'Move ' + fmt(pv.pointsMoving) + ' points?' }),
          el('p', {
            text:
              'Both accounts have progress. This app\u2019s ' +
              fmt(pv.pointsMoving) +
              ' points, unlocks and cards join ' +
              whoseAccount(pv.account) +
              ' (ending ' +
              pv.account.ending +
              ').',
          }),
          el('p', {
            class: 'lq-muted',
            text: 'Only go on if that account is yours. A wrong link can be undone by Giddy\u2019s within 7 days.',
          }),
          el('button', {
            class: 'lq-btn lq-primary',
            disabled: state.busy,
            onclick: function () {
              confirmLink(true);
            },
            text: 'Move ' + fmt(pv.pointsMoving) + ' points',
          }),
          cancel,
        ]);
      }
      return el('div', { class: 'lq-card lq-linking', role: 'region', 'aria-label': 'Link accounts' }, [
        el('h3', { text: 'Link to this account?' }),
        el('div', { class: 'lq-pair' }, [accountBox('Joining', pv.account), accountBox('This app now', pv.you)]),
        // keepsYours (engine, Dec 29): the link was made on an empty account, so that one joins this one and nothing here moves.
        el('p', {
          text: pv.keepsYours
            ? 'That account is empty, so it joins this one. Your points stay here and ' + from + ' uses them too.'
            : pv.pointsMoving
              ? 'Your ' + fmt(pv.pointsMoving) + ' points here move into the account you join. Points from both apps then add up there.'
              : 'This app joins that account and uses its points.',
        }),
        el('p', {
          class: 'lq-warn',
          text: 'Only link if you made this link yourself in your own ' + from + '. Someone else\u2019s link would give them your points.',
        }),
        pv.otherDevicesSignInAgain && pv.you.hasProgress
          ? el('p', { class: 'lq-muted', text: 'Other phones signed in to this app\u2019s account will need to sign in again.' })
          : null,
        el('button', {
          class: 'lq-btn lq-primary',
          disabled: state.busy,
          onclick: function () {
            confirmLink(false);
          },
          text: 'Link accounts',
        }),
        cancel,
      ]);
    }

    /** The confirm for a typed join code: the other app's account (and its points) joins this one. */
    function joinCard(l) {
      var pv = l.preview;
      var from = nameOf(pv.fromApp);
      var cancel = el('button', { class: 'lq-link', disabled: state.busy, onclick: cancelLink, text: 'Cancel' });
      var region = function (kids) {
        return el('div', { class: 'lq-card lq-linking', role: 'region', 'aria-label': 'Add ' + from }, kids);
      };
      if (pv.alreadyLinked)
        return region([
          el('h3', { text: 'Already linked' }),
          el('p', { text: 'That ' + from + ' is already on this account.' }),
          el('button', {
            class: 'lq-btn lq-primary',
            onclick: function () {
              confirmJoin(false);
            },
            text: 'OK',
          }),
        ]);
      if (l.step === 2) {
        return region([
          el('h3', { text: 'Move ' + fmt(pv.pointsMoving) + ' points in?' }),
          el('p', {
            text:
              'Both accounts have progress. ' +
              (pv.account.guest ? 'The guest account\u2019s ' : pv.account.name + '\u2019s ') +
              fmt(pv.pointsMoving) +
              ' points, unlocks and cards join this account (ending ' +
              pv.you.ending +
              ').',
          }),
          el('p', { class: 'lq-muted', text: 'A wrong link can be undone by Giddy\u2019s within 7 days.' }),
          el('button', {
            class: 'lq-btn lq-primary',
            disabled: state.busy,
            onclick: function () {
              confirmJoin(true);
            },
            text: 'Move ' + fmt(pv.pointsMoving) + ' points',
          }),
          cancel,
        ]);
      }
      return region([
        el('h3', { text: 'Add this ' + from + ' to your account?' }),
        el('div', { class: 'lq-pair' }, [accountBox('Joining', pv.account), accountBox('Your account', pv.you)]),
        el('p', {
          text: pv.pointsMoving
            ? 'Its ' + fmt(pv.pointsMoving) + ' points move into your account. Points from both then add up here.'
            : 'It joins your account and uses its points.',
        }),
        el('p', {
          class: 'lq-warn',
          text: 'Only go on if this code is on your own ' + from + ' screen. That ' + from + ' can use your points from now on.',
        }),
        el('button', {
          class: 'lq-btn lq-primary',
          disabled: state.busy,
          onclick: function () {
            confirmJoin(false);
          },
          text: 'Add ' + from,
        }),
        cancel,
      ]);
    }

    function unlocksCard() {
      var cat = state.catalog;
      if (!cat) return null;
      // Priced items, owned ones, and cards with no price: those are found in play (in their own app), so they show where to get them.
      var items = cat.items.filter(function (i) {
        return i.price > 0 || i.owned || i.price == null;
      });
      var groups = {};
      items.forEach(function (i) {
        var g = i.collection || i.kind;
        (groups[g] = groups[g] || []).push(i);
      });
      var off = state.status !== 'online' || !state.me;
      return el(
        'div',
        { class: 'lq-card' },
        [el('h3', { text: 'Unlocks' })].concat(
          Object.keys(groups).map(function (g) {
            return el('div', { class: 'lq-group' }, [
              el('p', { class: 'lq-muted lq-group-name', text: g.replace(/-/g, ' ') }),
              el(
                'ul',
                { class: 'lq-items' },
                groups[g].map(function (i) {
                  var owned = state.me
                    ? state.me.owned
                      ? Object.keys(state.me.owned).some(function (k) {
                          return state.me.owned[k].indexOf(i.id) >= 0;
                        })
                      : i.owned
                    : i.price === 0;
                  return el('li', { class: 'lq-item' + (owned ? ' lq-owned' : '') }, [
                    el('span', { class: 'lq-item-name', text: i.name }),
                    owned
                      ? el('span', { class: 'lq-tag', text: 'Open' })
                      : i.price == null
                        ? el('span', {
                            class: 'lq-tag lq-found',
                            text: i.origin && i.origin !== app ? 'Unlock in ' + appName(i.origin) : 'Found in play',
                          })
                        : el('button', {
                            class: 'lq-btn lq-small',
                            disabled: off || state.busy,
                            onclick: function () {
                              unlock(i);
                            },
                            'aria-label': 'Unlock ' + i.name + ' for ' + fmt(i.price) + ' points',
                            text: fmt(i.price),
                          }),
                  ]);
                }),
              ),
            ]);
          }),
        ),
      );
    }

    function boardsCard() {
      var b = state.board;
      var d = b.data;
      var me = state.me;
      var tabs = [];
      if (state.boardsKnown) tabs.push([app, appName(app)]);
      tabs.push(['giddys', 'Giddy\u2019s']);
      if (!state.boardsKnown && b.id === app) {
        b.id = 'giddys';
        loadBoard().then(render);
      }
      var on = me && me.profile && me.profile.onLeaderboards;
      var nameInput = el('input', {
        class: 'lq-input',
        value: me && !me.profile.guest ? me.profile.name : '',
        placeholder: 'Pick a name',
        maxlength: '20',
        'aria-label': 'Name on leaderboards',
      });
      // Once named, the player name is changed in one place, the OFiD account page (Madden, Jan 2, 2027); a guest still picks one here
      var named = me && me.profile && !me.profile.guest && me.profile.nameChosen !== false;
      return el('div', { class: 'lq-card' }, [
        el('h3', { text: 'Leaderboards' }),
        el(
          'div',
          { class: 'lq-tabs', role: 'tablist' },
          tabs
            .map(function (t) {
              return el('button', {
                class: 'lq-tab' + (b.id === t[0] ? ' lq-on' : ''),
                role: 'tab',
                'aria-selected': String(b.id === t[0]),
                onclick: function () {
                  b.id = t[0];
                  act(loadBoard);
                },
                text: t[1],
              });
            })
            .concat([
              el('button', {
                class: 'lq-tab lq-right' + (b.period === 'week' ? ' lq-on' : ''),
                onclick: function () {
                  b.period = 'week';
                  act(loadBoard);
                },
                text: 'Week',
              }),
              el('button', {
                class: 'lq-tab' + (b.period === 'all' ? ' lq-on' : ''),
                onclick: function () {
                  b.period = 'all';
                  act(loadBoard);
                },
                text: 'All time',
              }),
            ]),
        ),
        d && d.rows.length
          ? el(
              'ol',
              { class: 'lq-rows' },
              d.rows.map(function (r) {
                return el('li', { class: r.isYou ? 'lq-you' : '' }, [
                  el('span', { class: 'lq-rank', text: '#' + r.rank }),
                  el('span', { class: 'lq-row-name', text: r.name }),
                  el('span', { class: 'lq-row-val', text: fmt(r.value) }),
                ]);
              }),
            )
          : el('p', {
              class: 'lq-muted',
              text: state.status === 'online' ? 'No one on this board yet.' : 'Boards show when you are online.',
            }),
        d &&
        d.you &&
        !d.rows.some(function (r) {
          return r.isYou;
        })
          ? el('p', { class: 'lq-you-line', text: 'You are #' + d.you.rank + ' with ' + fmt(d.you.value) })
          : null,
        me && me.profile && 'onLeaderboards' in me.profile
          ? el('div', { class: 'lq-optin' }, [
              el('label', { class: 'lq-switch' }, [
                el('input', {
                  type: 'checkbox',
                  checked: !!on,
                  disabled: state.status !== 'online' || state.busy,
                  onchange: function (e) {
                    setBoards(e.target.checked, nameInput.value.trim());
                  },
                }),
                ' Show me on leaderboards',
              ]),
              named
                ? playerLine(me.profile.name)
                : el('div', { class: 'lq-row' }, [
                    nameInput,
                    el('button', {
                      class: 'lq-btn lq-small',
                      disabled: state.status !== 'online' || state.busy,
                      onclick: function () {
                        setBoards(!!on, nameInput.value.trim());
                      },
                      text: 'Save name',
                    }),
                  ]),
            ])
          : null,
      ]);
    }

    /** The named player's line under the switch: the name, and a link to change it on the OFiD account page (signed in across with goTo). */
    function playerLine(name) {
      var A = root.LiquidityAccountSession;
      var link = el('a', {
        href: ACCOUNT_PAGE,
        text: 'Change it on your OFiD account',
        onclick: function (e) {
          if (A && A.signedIn && A.signedIn()) {
            e.preventDefault();
            A.goTo(ACCOUNT_PAGE);
          }
        },
      });
      return el('p', { class: 'lq-muted' }, ['Player name: ', el('strong', { text: name }), ' \u00b7 ', link]);
    }

    function shareCard() {
      if (!state.me || !state.shareKnown) return null;
      return el('div', { class: 'lq-card lq-share' }, [
        el('button', { class: 'lq-btn', disabled: state.status !== 'online' || state.busy, onclick: share, text: 'Share my rank' }),
        el('p', { class: 'lq-muted', text: 'Shares your name, rank and points only.' }),
      ]);
    }

    function render() {
      if (!state.alive) return;
      var parts = { account: accountCard, apps: appsCard, unlocks: unlocksCard, boards: boardsCard, share: shareCard };
      var kids = [el('header', { class: 'lq-head' }, [el('h2', { text: opts.title || 'Giddy\u2019s points' }), statusBadge()]), linkCard()];
      sections.forEach(function (s) {
        if (parts[s]) kids.push(parts[s]());
      });
      if (state.message) kids.push(el('p', { class: 'lq-message', role: 'alert', text: state.message }));
      // Keep what the player was typing (and where) across redraws.
      var active =
        document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
      var typed = {};
      if (!state.clearInputs)
        Array.prototype.forEach.call(box.querySelectorAll('input.lq-input'), function (i) {
          if (i.dataset.dirty) typed[i.getAttribute('aria-label')] = i.value;
        });
      state.clearInputs = false;
      while (box.firstChild) box.removeChild(box.firstChild);
      kids.forEach(function (k) {
        if (k) box.appendChild(k);
      });
      Array.prototype.forEach.call(box.querySelectorAll('input.lq-input'), function (i) {
        var k = i.getAttribute('aria-label');
        if (k in typed) {
          i.value = typed[k];
          i.dataset.dirty = '1';
        }
        i.addEventListener('input', function () {
          i.dataset.dirty = '1';
        });
        if (k === active) {
          i.focus();
          try {
            i.setSelectionRange(i.value.length, i.value.length);
          } catch (e) {
            /* not a text box */
          }
        }
      });
      box.classList.toggle('lq-busy', state.busy);
    }

    var onOnline = function () {
      refresh();
    };
    root.addEventListener && root.addEventListener('online', onOnline);
    render();
    refresh();

    return {
      version: VERSION,
      refresh: refresh,
      me: function () {
        return state.me;
      },
      acceptLink: acceptLink,
      withAccount: withAccount,
      destroy: function () {
        state.alive = false;
        clearInterval(state.codeTimer);
        if (state.link && state.link.resolve) state.link.resolve(false);
        if (live.parentNode) live.parentNode.removeChild(live);
        root.removeEventListener && root.removeEventListener('online', onOnline);
        if (box.parentNode) box.parentNode.removeChild(box);
      },
    };
  }

  root.LiquidityPanel = { mount: mount, version: VERSION };
})(typeof window !== 'undefined' ? window : this);
