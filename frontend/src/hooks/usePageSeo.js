import useSeo from './useSeo.js';
import useSiteContent from './useSiteContent.js';
import { pageSeo, pageJsonLd } from '../../shared/seo.js';

// Title, description, canonical, Open Graph and JSON-LD for a static page,
// from the same table the server middleware uses (shared/seo.js).
export function usePageSeo(key) {
  const content = useSiteContent();
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  useSeo(pageSeo(key, origin), pageJsonLd(key, origin, content));
}

export default usePageSeo;
