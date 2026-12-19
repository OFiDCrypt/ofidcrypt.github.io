import { defineConfig } from 'vite';
import { resolve } from 'path';
import { viteStaticCopy } from 'vite-plugin-static-copy';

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
            include: ['@phantom/browser-sdk', 'buffer'],
            force: true
        },

        build: {
            outDir: 'dist',
            emptyOutDir: true,
            rollupOptions: {
                input: {
                    wallet: resolve(__dirname, 'wallet.html'),
                    callback: resolve(__dirname, 'callback.html'),
                    'swap-test': resolve(__dirname, 'swap-test.html'),
                }
            }
        },

        server: {
            port: 5173,
            proxy: {
                '/api': {
                    target: 'https://giddy-key-swaps-production.up.railway.app',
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
                            'js/webapp/shop.js',
                            'js/webapp/swapUtils.js'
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
                    { src: 'tokens.html', dest: '.' }, // Giddy's tokens page (giddys.ca/tokens)
                    { src: 'media', dest: '.' }, // Giddy's and OFiDCrypt media (videos, posters), e.g. media/giddys/
                    // Giddy's Blinko and other Liquidity apps (the phone app projects in mobile/ and the tests stay out)
                    { src: ['apps/**', '!apps/**/mobile/**', '!apps/**/tests/**', '!apps/**/node_modules/**'], dest: '.' },
                    { src: 'promote', dest: '.' },

                    {
                        src: [
                            'index.html',
                            '404.html',
                            'bouncyball.html',
                            'cadg.html',
                            'cashlinks.html',
                            'cashlinks-updater.html',
                            'discover.html',
                            'explore.html',
                            'kincommunity.html',
                            'ofidkid.html',
                            'ofidtales.html',
                            'onegiddy.html',
                            'posts-page2.html',
                            'promote.html',
                            'redeem.html',
                            'shop.html',
                            'redeem-backup.html',
                            'swap-test.html',
                            'test-sdk.html'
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