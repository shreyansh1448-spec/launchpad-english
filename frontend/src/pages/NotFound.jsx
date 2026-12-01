import React from 'react';
import { Link } from 'react-router-dom';
import usePageSeo from '../hooks/usePageSeo.js';

// Rendered for unknown URLs. The server middleware sends the same page with
// an HTTP 404 status + noindex, so broken links never index as duplicates of Home.
export default function NotFound() {
  usePageSeo('notFound');
  return (
    <section className="section not-found">
      <div className="container center">
        <p className="not-found-code" aria-hidden="true">404</p>
        <h1>Page not found</h1>
        <p className="muted">Sorry, we couldn't find that page. It may have moved or the link may be mistyped.</p>
        <div className="not-found-actions">
          <Link className="btn" to="/">
            Go to Home
          </Link>
          <Link className="btn btn-outline" to="/online-courses">
            Online Courses
          </Link>
          <Link className="btn btn-outline" to="/offline-courses">
            Offline Courses
          </Link>
          <Link className="btn btn-outline" to="/contact">
            Contact Us
          </Link>
        </div>
      </div>
    </section>
  );
}
