import React from 'react';
import Breadcrumbs from '../components/Breadcrumbs.jsx';
import usePageSeo from '../hooks/usePageSeo.js';
import { pageCrumbs } from '../../shared/seo.js';

export default function PrivacyPolicy() {
  usePageSeo('privacy');
  return (
    <>
      <div className="page-hero">
        <div className="container">
          <Breadcrumbs crumbs={pageCrumbs('privacy')} light />
          <h1>Privacy Policy</h1>
          <p>How we collect, use and protect your information.</p>
        </div>
      </div>

      <section className="section">
        <div className="container" style={{ maxWidth: 860 }}>
          <p>
            At Launch Pad English, we value your privacy and are committed to protecting the personal information
            you share with us. When you register for a course, contact us, or use our website, we may collect
            information such as your name, email address, phone number, address, and course preferences to provide
            our educational services effectively.
          </p>
          <p>
            All payments are processed securely through trusted payment gateways, and we do not store your complete
            banking or card details.
          </p>
          <p>
            Your personal information is used only for course registration, communication, payment verification,
            student support, and improving our services. We do not sell, rent, or trade your personal information
            with any third party. We may share your information only when required by law or with trusted service
            providers who assist us in operating our website and delivering our services under strict confidentiality
            obligations.
          </p>
          <p>
            Our website may use cookies and analytics tools to improve user experience and understand website
            performance.
          </p>
          <p>
            We implement appropriate security measures to protect your data from unauthorized access, misuse, or
            disclosure; however, no internet transmission can be guaranteed to be completely secure.
          </p>
          <p>
            By using our website, you consent to the collection and use of your information as described in this
            Privacy Policy. Launch Pad English reserves the right to update or modify this Privacy Policy at any
            time, and any changes will be posted on this page. We encourage you to review this policy periodically
            to stay informed about how your information is protected.
          </p>
          <p>
            If you have any questions regarding our Privacy Policy or the handling of your personal information,
            please contact us through the contact details available on our website.
          </p>
        </div>
      </section>
    </>
  );
}
