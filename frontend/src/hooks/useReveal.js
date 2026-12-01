import { useEffect, useRef, useState } from 'react';

// Reveals an element (fade + slide up) the first time it scrolls into view.
// Falls back to always-visible if IntersectionObserver isn't available, so
// content is never hidden if JS is slow or unsupported. Visitors who prefer
// reduced motion get the content straight away (no hide-then-reveal), and a
// block that is already above the viewport (page opened at an anchor further
// down) is shown immediately.
export default function useReveal(options) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting || entry.boundingClientRect.bottom < 0) {
          setVisible(true);
          observer.unobserve(el);
        }
      },
      { threshold: 0.15, ...options }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, visible];
}
