// The one version mark for the files the blog and the docs share (blog/src/render.mjs and learn/src/build.mjs both use it).
// Raise it whenever one of those files changes, so phones that kept an older copy fetch the new one. Without it, an iPhone that
// had blog.ofidcrypt.com open before Jan 1, 2027 kept the old lower bar styles (Madden, Jan 1: the blog's bar "isn't formatted
// properly" while the docs' bar was right). shareStyles() is the stylesheet lines both page heads start with.
export const ASSETS_V = '20270102c';
const SHARED = ['/brands/ofidcrypt/brand.css', '/liquidity/core.css', '/liquidity/tabs.css', '/liquidity/docs.css'];
export const sharedStyles = (indent = '  ') => SHARED.map((href) => `${indent}<link rel="stylesheet" href="${href}?v=${ASSETS_V}">`).join('\n');
