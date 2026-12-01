// Page-level SEO shared by the React app (src/hooks/usePageSeo.js) and the
// Pages Functions middleware (functions/_middleware.js), so the server-rendered
// <head> a crawler sees and the tags React sets during in-app navigation are
// always identical. Course pages have their own helpers in ./course.js.
//
// Every indexable page gets a unique title + description written for one
// primary search intent (see the keyword map in the README). Facts used in
// structured data are only ones the business already publishes on the site -
// no ratings, awards or affiliations are asserted here.
import { SITE_NAME, stripHtml } from './course.js';

export const BUSINESS = {
  name: SITE_NAME,
  phone: '+91 98105 72736',
  email: 'launchpadenglish@gmail.com',
  streetAddress: 'Thapar House, Gautam Nagar, Green Park Metro Gate No. 2',
  locality: 'New Delhi',
  region: 'Delhi',
  postalCode: '110049',
  country: 'IN',
  lat: 28.558361,
  lng: 77.2081812,
  mapUrl: 'https://maps.app.goo.gl/FRorYAGZGYHqL8Z96',
  foundingYear: '2010',
};

// key -> { path, title, description, crumb }. `crumb` = breadcrumb label.
export const PAGES = {
  home: {
    path: '/',
    title: 'English Speaking Institute in Delhi | Spoken English, IELTS & PTE - Launch Pad English',
    description:
      'Launch Pad English is an English speaking institute in Green Park, South Delhi - spoken English, IELTS and PTE coaching in live online and classroom batches.',
  },
  about: {
    path: '/about',
    crumb: 'About Us',
    title: 'About Us - English Language Institute in Delhi Since 2010 | Launch Pad English',
    description:
      'Meet Launch Pad English, an English language institute in Green Park, Delhi training students and professionals in spoken English, IELTS and PTE since 2010.',
  },
  contact: {
    path: '/contact',
    crumb: 'Contact',
    title: 'Contact Us - English Coaching near Green Park Metro, Delhi | Launch Pad English',
    description:
      'Visit our English coaching centre at Thapar House, Gautam Nagar, near Green Park Metro Gate 2, New Delhi - or call +91 98105 72736 / WhatsApp us.',
  },
  faqs: {
    path: '/faqs',
    crumb: 'FAQs',
    title: 'FAQs - Courses, Fees, Batches & Certificates | Launch Pad English',
    description:
      'Answers about Launch Pad English courses, online and offline batches, fees, certificates and how to enrol in spoken English, IELTS or PTE coaching.',
  },
  counselling: {
    path: '/counselling',
    crumb: 'Free Counselling',
    title: 'Free English Course Counselling & Level Assessment | Launch Pad English',
    description:
      'Book a free one-to-one counselling session: get your English level assessed and a course and batch recommendation for spoken English, IELTS or PTE.',
  },
  blog: {
    path: '/blog',
    crumb: 'Blog',
    title: 'English Learning Blog - Tips for Speaking, IELTS & PTE | Launch Pad English',
    description:
      'Practical articles on spoken English, grammar, vocabulary, interviews, IELTS and PTE preparation from the trainers at Launch Pad English, Delhi.',
  },
  gallery: {
    path: '/gallery',
    crumb: 'Gallery',
    title: 'Gallery - Classroom Sessions & Student Moments | Launch Pad English',
    description:
      'Photos and videos from Launch Pad English classrooms, events and student activities at our Green Park, South Delhi campus.',
  },
  privacy: {
    path: '/privacy-policy',
    crumb: 'Privacy Policy',
    title: 'Privacy Policy | Launch Pad English',
    description: 'How Launch Pad English collects, uses and protects the personal information you share with us.',
  },
  terms: {
    path: '/terms-and-conditions',
    crumb: 'Terms & Conditions',
    title: 'Terms & Conditions | Launch Pad English',
    description: 'The terms and conditions for using the Launch Pad English website and enrolling in our courses.',
  },
  refund: {
    path: '/cancellation-refund-policy',
    crumb: 'Cancellation & Refund Policy',
    title: 'Cancellation & Refund Policy | Launch Pad English',
    description: 'Launch Pad English cancellation and refund policy for online and offline course enrolments.',
  },
  notFound: {
    path: '',
    title: 'Page Not Found | Launch Pad English',
    description: 'The page you were looking for could not be found. Explore our spoken English, IELTS and PTE courses instead.',
    noindex: true,
  },
};

const PATH_TO_KEY = Object.fromEntries(Object.entries(PAGES).filter(([, p]) => p.path).map(([k, p]) => [p.path, k]));

export function pageKeyForPath(path) {
  return PATH_TO_KEY[path] || null;
}

function ogImage(origin) {
  return `${origin}/images/logo.png`;
}

export function pageSeo(key, origin) {
  const p = PAGES[key] || PAGES.notFound;
  return {
    title: p.title,
    description: p.description,
    canonical: p.path ? `${origin}${p.path}` : '',
    ogTitle: p.title,
    ogDescription: p.description,
    ogImage: ogImage(origin),
    ogType: 'website',
    noindex: !!p.noindex,
  };
}

export function pageCrumbs(key) {
  const p = PAGES[key];
  if (!p || key === 'home' || !p.crumb) return null;
  return [
    { name: 'Home', path: '/' },
    { name: p.crumb, path: p.path },
  ];
}

export function breadcrumbJsonLd(crumbs, origin) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${origin}${c.path}` })),
  };
}

// Mon-Sat 9-9 is the default published on the site; only emitted as
// structured opening hours when the admin-edited text still says exactly that.
function openingHours(workingHours) {
  const text = (workingHours || 'Mon - Sat, 9:00 AM - 9:00 PM').replace(/\s+/g, ' ').trim().toLowerCase();
  if (text !== 'mon - sat, 9:00 am - 9:00 pm') return undefined;
  return [
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      opens: '09:00',
      closes: '21:00',
    },
  ];
}

// EducationalOrganization + LocalBusiness for the institute, from site content.
export function organizationJsonLd(origin, content = {}) {
  const social = Object.values(content?.social || {}).filter((u) => typeof u === 'string' && /^https?:\/\//.test(u));
  const phone = content?.phone || BUSINESS.phone;
  return {
    '@context': 'https://schema.org',
    '@type': ['EducationalOrganization', 'LocalBusiness'],
    '@id': `${origin}/#organization`,
    name: content?.siteName || BUSINESS.name,
    url: `${origin}/`,
    logo: `${origin}/images/logo.png`,
    image: `${origin}/images/logo.png`,
    description: PAGES.home.description,
    telephone: phone,
    email: content?.email || BUSINESS.email,
    foundingDate: BUSINESS.foundingYear,
    address: {
      '@type': 'PostalAddress',
      streetAddress: BUSINESS.streetAddress,
      addressLocality: BUSINESS.locality,
      addressRegion: BUSINESS.region,
      postalCode: BUSINESS.postalCode,
      addressCountry: BUSINESS.country,
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: content?.mapLat || BUSINESS.lat,
      longitude: content?.mapLng || BUSINESS.lng,
    },
    hasMap: content?.mapPlaceUrl || BUSINESS.mapUrl,
    areaServed: { '@type': 'City', name: 'Delhi' },
    openingHoursSpecification: openingHours(content?.workingHours),
    ...(social.length ? { sameAs: social } : {}),
  };
}

export function websiteJsonLd(origin) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    name: SITE_NAME,
    url: `${origin}/`,
    inLanguage: 'en-IN',
    publisher: { '@id': `${origin}/#organization` },
  };
}

// All JSON-LD blocks for a static page key.
export function pageJsonLd(key, origin, content) {
  const out = [];
  if (key === 'home') out.push(organizationJsonLd(origin, content), websiteJsonLd(origin));
  if (key === 'contact' || key === 'about') out.push(organizationJsonLd(origin, content));
  const crumbs = pageCrumbs(key);
  if (crumbs) out.push(breadcrumbJsonLd(crumbs, origin));
  return out;
}

// ------------------------------------------------------------------ blog

function truncate(text, max) {
  if (!text || text.length <= max) return text || '';
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 40 ? cut.lastIndexOf(' ') : cut.length)}…`;
}

function absolute(origin, url) {
  if (!url || url.startsWith('data:')) return '';
  return /^https?:\/\//i.test(url) ? url : `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function blogCrumbs(post) {
  return [
    { name: 'Home', path: '/' },
    { name: 'Blog', path: '/blog' },
    { name: post.title, path: `/blog/${post.slug}` },
  ];
}

export function blogPostSeo(post, origin) {
  const description = truncate(stripHtml(post.excerpt || post.content || ''), 158) || PAGES.blog.description;
  const title = `${post.title} | ${SITE_NAME}`;
  return {
    title: title.length > 70 ? post.title : title,
    description,
    canonical: `${origin}/blog/${post.slug}`,
    ogTitle: post.title,
    ogDescription: description,
    ogImage: absolute(origin, post.thumbnail) || ogImage(origin),
    ogType: 'article',
  };
}

export function blogPostJsonLd(post, origin) {
  const seo = blogPostSeo(post, origin);
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: truncate(post.title, 110),
      description: seo.description,
      image: seo.ogImage ? [seo.ogImage] : undefined,
      datePublished: post.publishedAt,
      dateModified: post.updatedAt || post.publishedAt,
      mainEntityOfPage: seo.canonical,
      author: { '@type': 'Organization', name: SITE_NAME, url: `${origin}/` },
      publisher: { '@type': 'Organization', name: SITE_NAME, logo: { '@type': 'ImageObject', url: `${origin}/images/logo.png` } },
    },
    breadcrumbJsonLd(blogCrumbs(post), origin),
  ];
}
