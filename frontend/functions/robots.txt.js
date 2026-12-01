// /robots.txt - points crawlers at the dynamic sitemap for whichever domain
// served the request. The admin panel and JSON API stay out of the index;
// uploaded images served from /api/media stay crawlable for image search.
export function onRequestGet({ request }) {
  const { origin } = new URL(request.url);
  const body = ['User-agent: *', 'Allow: /', 'Allow: /api/media/', 'Disallow: /admin', 'Disallow: /api/', '', `Sitemap: ${origin}/sitemap.xml`, ''].join(
    '\n'
  );
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' },
  });
}
