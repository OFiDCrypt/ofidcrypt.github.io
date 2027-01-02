import { defineConfig } from 'vite';
import { resolve } from 'path';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import './assets/js/site/servers.js';   // the site's server addresses (GIDDYS_SERVERS)

export default defineConfig(({ command }) => {
    const config = {
        root: '.',
        publicDir: 'public',

        // Fixes the Buffer/Externalization issue
        define: {
            'process.env': {},
            global: 'window',
        },
        resolve: {
            alias: {
                buffer: 'buffer',
            },
        },

        optimizeDeps: {
            include: ['buffer'],
            force: true
        },

        build: {
            outDir: 'dist',
            emptyOutDir: true,
            rollupOptions: {
                input: {
                    wallet: resolve(__dirname, 'wallet.html'),
                    callback: resolve(__dirname, 'callback.html'),
                    'admin/test/swap': resolve(__dirname, 'admin/test/swap.html'), // admin.giddys.ca/test/swap, behind Cloudflare Access
                    // Sign-in plug-in (Privy): one fixed file that the wallet module loads only when someone signs in
                    'privy-sign-in': resolve(__dirname, 'plugins/privy/privy-sign-in.js'),
                },
                // Keeps the plug-in's own exports (start) in its file
                preserveEntrySignatures: 'exports-only',
                output: {
                    entryFileNames: (chunk) => (chunk.name === 'privy-sign-in'
                        ? 'assets/js/wallet/sign-in/privy.js'
                        : 'assets/[name]-[hash].js'),
                },
            }
        },

        server: {
            port: 5173,
            proxy: {
                '/api': {
                    target: globalThis.GIDDYS_SERVERS.swap,
                    changeOrigin: true,
                    secure: true
                }
            }
        },

        plugins: []
    };

    if (command === 'build') {
        config.plugins.push(
            viteStaticCopy({
                targets: [
                    {
                        src: 'assets',
                        dest: '.',
                        overwrite: true,
                        ignore: [
                            'js/webapp/wallet.js',
                            'js/webapp/wallet/**',   // wallet.js's parts, bundled into it
                            'js/webapp/shop.js'
                        ]
                    },
                    { src: 'docs', dest: '.' },
                    { src: 'pages', dest: '.' },
                    { src: 'explore', dest: '.' },
                    { src: 'game', dest: '.' },
                    { src: 'brands', dest: '.' },
                    { src: 'liquidity', dest: '.' },
                    { src: 'stores', dest: '.' },
                    { src: 'giddys', dest: '.' },
                    // OFiDCrypt docs (docs.ofidcrypt.com): pages built by learn/src/build.mjs
                    { src: 'learn', dest: '.' },
                    // OFiDCrypt blog (blog.ofidcrypt.com once moved): posts built by blog/src/build.mjs
                    { src: 'blog', dest: '.' },
                    { src: 'tokens.html', dest: '.' }, // Giddy's tokens page (giddys.ca/tokens)
                    { src: 'collectibles.html', dest: '.' }, // Giddy's collectibles page (giddys.ca/collectibles)
                    { src: 'blinko.html', dest: '.' }, // Giddy's Blinko landing page (giddys.ca/blinko); the game itself is apps/giddys-blinko/ (blinko.giddys.ca)
                    { src: 'media', dest: '.' }, // Giddy's and OFiDCrypt media (videos, posters), e.g. media/giddys/
                    // Giddy's Blinko and other Liquidity apps (the phone app projects in mobile/ and the tests stay out)
                    { src: ['apps/**', '!apps/**/mobile/**', '!apps/**/tests/**', '!apps/**/node_modules/**'], dest: '.' },
                    { src: 'promote', dest: '.' },
                    // Admin and test pages: served only on admin.giddys.ca, behind Cloudflare Access (see functions/_middleware.js).
                    // admin/test/swap.html is built by Vite (input above), so it is not copied here.
                    { src: ['admin/*.html', 'admin/*.js', 'admin/*.css', 'admin/vendor/*', 'admin/test/redeem.html'], dest: '.' }, // folders kept: dist/admin/... (admin/*.js and admin/vendor/: the blog editor)

                    {
                        src: [
                            'index.html',
                            '404.html',
                            'bouncyball.html',
                            'cadg.html',
                            'cashlinks.html',
                            'discover.html',
                            'explore.html',
                            'kincommunity.html',
                            'leaderboard.html',
                            'ofidkid.html',
                            'ofidtales.html',
                            'onegiddy.html',
                            'posts-page2.html',
                            'pay.html',      // pay by phone's phone page (wallet.giddys.ca/pay, liquidity/pay-by-phone/phone.js)
                            'promote.html',
                            'redeem.html',
                            'shop.html',
                            'wheel.html'
                        ],
                        dest: '.'
                    },

                    {
                        src: [
                            '*.json',
                            '*.txt',
                            '*.xml',
                            '*.ico',
                            '*.PNG',
                            '*.png',
                            'CNAME',
                            'robots.txt',
                            'sitemap.xml'
                        ],
                        dest: '.'
                    }
                ]
            })
        );
    }

    return config;
});