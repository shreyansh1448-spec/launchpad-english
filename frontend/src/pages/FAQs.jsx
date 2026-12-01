import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import Accordion from '../components/Accordion.jsx';
import { GENERAL_FAQS } from '../data/faqs.js';
import Breadcrumbs from '../components/Breadcrumbs.jsx';
import usePageSeo from '../hooks/usePageSeo.js';
import { pageCrumbs } from '../../shared/seo.js';


export default function FAQs() {
  usePageSeo('faqs');
  const [courseFaqs, setCourseFaqs] = useState([]);

  useEffect(() => {
    api
      .getCourses()
      .then((courses) => {
        const flat = [];
        courses.forEach((c) => {
          (c.faqs || []).forEach((f) => flat.push({ ...f, course: c.title }));
        });
        setCourseFaqs(flat);
      })
      .catch(() => setCourseFaqs([]));
  }, []);

  return (
    <>
      <div className="page-hero">
        <div className="container">
          <Breadcrumbs crumbs={pageCrumbs('faqs')} light />
          <h1>Frequently Asked Questions</h1>
          <p>Everything you need to know before you enroll.</p>
        </div>
      </div>

      <section className="section">
        <div className="container grid grid-2">
          <div>
            <h2>General</h2>
            <Accordion items={GENERAL_FAQS} />
          </div>
          <div>
            <h2>Course-Specific</h2>
            <Accordion items={courseFaqs.map((f) => ({ q: f.q, a: f.a, note: `- ${f.course}` }))} />
          </div>
        </div>
      </section>
    </>
  );
}
