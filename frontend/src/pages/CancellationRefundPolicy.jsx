import React from 'react';
import Breadcrumbs from '../components/Breadcrumbs.jsx';
import usePageSeo from '../hooks/usePageSeo.js';
import { pageCrumbs } from '../../shared/seo.js';

export default function CancellationRefundPolicy() {
  usePageSeo('refund');
  return (
    <>
      <div className="page-hero">
        <div className="container">
          <Breadcrumbs crumbs={pageCrumbs('refund')} light />
          <h1>Cancellation &amp; Refund Policy</h1>
          <p>Please read our cancellation and refund terms before enrolling.</p>
        </div>
      </div>

      <section className="section">
        <div className="container" style={{ maxWidth: 860 }}>
          <p>
            All course registrations and payments made to Launch Pad English are final and non-refundable.
          </p>
          <p>
            We maintain a strict No Cancellation and No Refund Policy for all online and offline courses.
          </p>
          <p>
            Once a payment has been successfully processed, it cannot be cancelled, refunded, or transferred to
            another course or individual.
          </p>
          <p>
            Students are advised to carefully review the course details, fees, and schedules before making any
            payment.
          </p>
          <p>
            By enrolling in any course with Launch Pad English, you acknowledge and agree to this Cancellation &amp;
            Refund Policy.
          </p>
        </div>
      </section>
    </>
  );
}
