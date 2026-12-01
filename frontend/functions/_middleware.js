// Site-wide request handling that runs before every Pages Function and static
// asset. It keeps one canonical URL per page and gives every HTML page its own
// server-rendered <head> (the React app is a SPA, so without this every URL
// would ship index.html's generic title):
//
//   1. http -> https and www -> apex (301), except on localhost/previews.
//   2. /path/ -> /path and /index.html -> / (301), keeping the query string.
//   3. Static pages (/, /about, /contact, ...) -> index.html with that page's
//      title, description, canonical, Open Graph and JSON-LD (shared/seo.js).
//   4. /blog/:slug -> Article metadata from D1, or a real 404.
//   5. Old WordPress URLs (/<post-slug>/, /2023/05/<post-slug>/, /about-us/)
//      -> 301 to their new home; anything else unknown -> 404 page with
//      status 404 + noindex (instead of the SPA silently showing Home).
//   6. /admin* -> X-Robots-Tag: noindex. Missing assets -> real 404.
//
// Course pages, sitemap.xml and robots.txt have their own functions and pass
// straight through.
import { renderShell, breadcrumbHtml, esc } from './lib/seoPage.js';
import { serializeBlogPost, serializeSiteContent } from './lib/serialize.js';
import { pageKeyForPath, pageSeo, pageJsonLd, blogPostSeo, blogPostJsonLd, blogCrumbs } from '../shared/seo.js';

const CANONICAL_HOST = 'launchpadenglish.com';
const OWN_FUNCTION_PREFIXES = ['/online-courses', '/offline-courses', '/course/'];
const OWN_FUNCTION_PATHS = new Set(['/sitemap.xml', '/robots.txt']);
const LEGACY_ALIASES = {
  'about-us': '/about',
  'contact-us': '/contact',
  faq: '/faqs',
  blogs: '/blog',
  'free-counselling': '/counselling',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
};

function isLocal(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost');
}

function redirect(url, status = 301) {
  return new Response(null, { status, headers: { Location: url.toString(), 'Cache-Control': 'public, max-age=3600' } });
}

function withHeaders(response, extra) {
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(extra)) res.headers.set(k, v);
  return res;
}

async function siteContent(db) {
  try {
    const row = await db.prepare('SELECT * FROM site_content WHERE id = ?1').bind('1').first();
    return row ? serializeSiteContent(row) : {};
  } catch {
    return {};
  }
}

function notFoundBody() {
  return `
<div class="container section seo-prerender">
  <h1>Page not found</h1>
  <p>Sorry, we couldn't find that page. It may have moved.</p>
  <p><a href="/">Go to the home page</a> · <a href="/online-courses">Online courses</a> · <a href="/offline-courses">Offline courses</a> · <a href="/contact">Contact us</a></p>
</div>`;
}

async function renderNotFound(ctx, origin) {
  return renderShell(ctx, { seo: pageSeo('notFound', origin), jsonLd: [], bodyHtml: notFoundBody(), status: 404, noindex: true });
}

async function findPostSlug(db, slug) {
  if (!/^[a-z0-9][a-z0-9-]{0,200}$/i.test(slug)) return null;
  const row = await db.prepare('SELECT slug FROM blog_posts WHERE slug = ?1 AND active = 1').bind(slug.toLowerCase()).first();
  return row ? row.slug : null;
}

async function handle(ctx) {
  const { request, env, next } = ctx;
  const url = new URL(request.url);
  const local = isLocal(url.hostname);

  // 1. One scheme + host. (Cloudflare's "Always Use HTTPS" does the same at
  //    the edge; this is the in-code safety net.)
  if (!local && !url.hostname.endsWith('.pages.dev')) {
    if (url.protocol === 'http:' || url.hostname === `www.${CANONICAL_HOST}`) {
      url.protocol = 'https:';
      if (url.hostname === `www.${CANONICAL_HOST}`) url.hostname = CANONICAL_HOST;
      return redirect(url);
    }
  }

  const path = url.pathname;
  if (path.startsWith('/api/') || path === '/api') return next();
  if (request.method !== 'GET' && request.method !== 'HEAD') return next();

  // 2. Trailing slash / index.html -> clean URL.
  if (path === '/index.html') return redirect(new URL(`/${url.search}`, url));
  if (path.length > 1 && path.endsWith('/')) {
    return redirect(new URL(`${path.replace(/\/+$/, '') || '/'}${url.search}`, url));
  }

  const last = path.split('/').pop();
  const isAsset = /\.[a-z0-9]{2,5}$/i.test(last);

  if (OWN_FUNCTION_PATHS.has(path) || OWN_FUNCTION_PREFIXES.some((p) => path === p.replace(/\/$/, '') || path.startsWith(p.endsWith('/') ? p : `${p}/`))) {
    return next();
  }

  if (isAsset) {
    // Without a 404.html, Pages answers a missing file with index.html (200).
    const res = await next();
    if (res.status === 200 && !/\.html?$/i.test(last) && (res.headers.get('content-type') || '').includes('text/html')) {
      return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    return res;
  }

  // 6. Admin panel: never indexed.
  if (path === '/admin' || path.startsWith('/admin/')) {
    return withHeaders(await next(), { 'X-Robots-Tag': 'noindex, nofollow', ...SECURITY_HEADERS });
  }

  const origin = url.origin;

  // 3. Static pages.
  const key = pageKeyForPath(path);
  if (key) {
    const needsOrg = key === 'home' || key === 'contact' || key === 'about';
    const content = needsOrg ? await siteContent(env.DB) : {};
    return renderShell(ctx, { seo: pageSeo(key, origin), jsonLd: pageJsonLd(key, origin, content), headers: SECURITY_HEADERS });
  }

  // 4. Blog posts.
  const blog = path.match(/^\/blog\/([^/]+)$/);
  if (blog) {
    const raw = blog[1];
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      /* malformed escape - use as-is */
    }
    // Slugs are normally plain ASCII; a few imported ones are stored
    // percent-encoded (emoji prefix), so match either spelling.
    const row =
      raw.length <= 400
        ? await env.DB.prepare('SELECT * FROM blog_posts WHERE slug IN (?1, ?2, ?3) AND active = 1')
            .bind(decoded.toLowerCase(), encodeURIComponent(decoded).toLowerCase(), raw.toLowerCase())
            .first()
        : null;
    if (!row) return renderNotFound(ctx, origin);
    if (row.slug !== raw && row.slug !== decoded) return redirect(new URL(`/blog/${row.slug}`, url));
    const post = serializeBlogPost(row);
    const body = `
<div class="container section seo-prerender">
  ${breadcrumbHtml(blogCrumbs(post))}
  <article><h1>${esc(post.title)}</h1>${post.content || ''}</article>
</div>`;
    return renderShell(ctx, {
      seo: blogPostSeo(post, origin),
      jsonLd: blogPostJsonLd(post, origin),
      bodyHtml: body,
      headers: SECURITY_HEADERS,
    });
  }

  // 5. Legacy WordPress URLs, then a real 404.
  const segments = path.split('/').filter(Boolean).map((s) => decodeURIComponent(s).toLowerCase());
  const tail = segments[segments.length - 1] || '';
  if (LEGACY_ALIASES[tail] && segments.length === 1) return redirect(new URL(LEGACY_ALIASES[tail], url));
  const legacyPost = segments.length <= 4 ? await findPostSlug(env.DB, tail) : null;
  if (legacyPost) return redirect(new URL(`/blog/${legacyPost}`, url));

  return renderNotFound(ctx, origin);
}

export async function onRequest(ctx) {
  try {
    return await handle(ctx);
  } catch (err) {
    // Never take the site down over SEO: fall back to the plain response.
    console.error('middleware error', err);
    return ctx.next();
  }
}
