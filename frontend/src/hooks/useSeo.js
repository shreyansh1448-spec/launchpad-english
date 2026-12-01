import { useEffect } from 'react';

// Must match the defaults in index.html - restored when a page that set its
// own SEO tags unmounts, so e.g. /about never keeps a course's canonical URL.
const DEFAULT_TITLE = 'English Speaking Institute in Delhi | Spoken English, IELTS & PTE - Launch Pad English';
const DEFAULT_DESCRIPTION =
  'Launch Pad English is an English speaking institute in Green Park, South Delhi - spoken English, IELTS and PTE coaching in live online and classroom batches.';

function addTag(tag, attrs, text) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text) el.textContent = text;
  el.setAttribute('data-seo', '1');
  document.head.appendChild(el);
}

function setDescription(text) {
  let el = document.head.querySelector('meta[name="description"]');
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', 'description');
    document.head.appendChild(el);
  }
  el.setAttribute('content', text);
}

function clearTags() {
  document.head.querySelectorAll('[data-seo]').forEach((el) => el.remove());
}

// Client-side twin of functions/lib/seoPage.js: keeps <title>, description,
// canonical, Open Graph and JSON-LD in sync during in-app navigation. `seo`
// comes from shared/course.js (courseSeo / listingSeo) so both agree.
export default function useSeo(seo, jsonLd = []) {
  const key = seo ? JSON.stringify([seo, jsonLd]) : '';
  useEffect(() => {
    if (!seo) return undefined;
    document.title = seo.title;
    setDescription(seo.description);
    clearTags();
    if (seo.canonical) addTag('link', { rel: 'canonical', href: seo.canonical });
    const og = {
      'og:type': seo.ogType || 'website',
      'og:site_name': 'Launch Pad English',
      'og:title': seo.ogTitle,
      'og:description': seo.ogDescription,
      'og:url': seo.canonical,
      'og:locale': 'en_IN',
      'og:image': seo.ogImage,
    };
    for (const [property, content] of Object.entries(og)) if (content) addTag('meta', { property, content });
    addTag('meta', { name: 'twitter:card', content: 'summary_large_image' });
    if (seo.ogTitle) addTag('meta', { name: 'twitter:title', content: seo.ogTitle });
    if (seo.ogDescription) addTag('meta', { name: 'twitter:description', content: seo.ogDescription });
    if (seo.ogImage) addTag('meta', { name: 'twitter:image', content: seo.ogImage });
    if (seo.keywords) addTag('meta', { name: 'keywords', content: seo.keywords });
    if (seo.noindex) addTag('meta', { name: 'robots', content: 'noindex' });
    for (const block of jsonLd) addTag('script', { type: 'application/ld+json' }, JSON.stringify(block));

    return () => {
      clearTags();
      document.title = DEFAULT_TITLE;
      setDescription(DEFAULT_DESCRIPTION);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
