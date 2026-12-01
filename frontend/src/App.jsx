import React, { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import FloatingContact from './components/FloatingContact.jsx';
import CounsellingPopup from './components/CounsellingPopup.jsx';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import CourseListing from './pages/CourseListing.jsx';
import CourseDetail, { LegacyCourseRedirect } from './pages/CourseDetail.jsx';
import GalleryPage from './pages/GalleryPage.jsx';
import Blog from './pages/Blog.jsx';
import BlogPost from './pages/BlogPost.jsx';
import Counselling from './pages/Counselling.jsx';
import FAQs from './pages/FAQs.jsx';
import Contact from './pages/Contact.jsx';
import PrivacyPolicy from './pages/PrivacyPolicy.jsx';
import TermsConditions from './pages/TermsConditions.jsx';
import CancellationRefundPolicy from './pages/CancellationRefundPolicy.jsx';
import NotFound from './pages/NotFound.jsx';
const RequireAdmin = lazy(() => import('./admin/RequireAdmin.jsx'));
const AdminLogin = lazy(() => import('./pages/admin/AdminLogin.jsx'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout.jsx'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.jsx'));
const AdminCourses = lazy(() => import('./pages/admin/AdminCourses.jsx'));
const AdminCourseEditor = lazy(() => import('./pages/admin/AdminCourseEditor.jsx'));
const AdminBatches = lazy(() => import('./pages/admin/AdminBatches.jsx'));
const AdminStudents = lazy(() => import('./pages/admin/AdminStudents.jsx'));
const AdminSiteContent = lazy(() => import('./pages/admin/AdminSiteContent.jsx'));
const AdminHomePage = lazy(() => import('./pages/admin/AdminHomePage.jsx'));
const AdminGallery = lazy(() => import('./pages/admin/AdminGallery.jsx'));
const AdminBlog = lazy(() => import('./pages/admin/AdminBlog.jsx'));
const AdminReviews = lazy(() => import('./pages/admin/AdminReviews.jsx'));
const AdminLeads = lazy(() => import('./pages/admin/AdminLeads.jsx'));
const AdminOrders = lazy(() => import('./pages/admin/AdminOrders.jsx'));
const AdminAccount = lazy(() => import('./pages/admin/AdminAccount.jsx'));

export default function App() {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  // React Router doesn't reset scroll position on navigation the way a full
  // page load does, so clicking a link (e.g. from the footer) while scrolled
  // down otherwise lands on the new page still scrolled down. Skipped when
  // there's a hash (e.g. /#gallery) so the existing anchor-scroll logic in
  // Home.jsx can take over instead.
  useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  return (
    <>
      {!isAdmin && (
        <a
          className="skip-link"
          href="#main-content"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById('main-content')?.focus();
          }}
        >
          Skip to main content
        </a>
      )}
      {!isAdmin && <Header />}
      <main id="main-content" tabIndex={-1}>
        <Suspense fallback={<p className="center muted section">Loading…</p>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/online-courses" element={<CourseListing mode="online" key="online" />} />
          <Route path="/online-courses/:slug" element={<CourseDetail mode="online" key="online" />} />
          <Route path="/offline-courses" element={<CourseListing mode="offline" key="offline" />} />
          <Route path="/offline-courses/:slug" element={<CourseDetail mode="offline" key="offline" />} />
          <Route path="/course/:mode/:slug" element={<LegacyCourseRedirect />} />
          <Route path="/gallery" element={<GalleryPage />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/:slug" element={<BlogPost />} />
          <Route path="/counselling" element={<Counselling />} />
          <Route path="/faqs" element={<FAQs />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/terms-and-conditions" element={<TermsConditions />} />
          <Route path="/cancellation-refund-policy" element={<CancellationRefundPolicy />} />

          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<RequireAdmin />}>
            <Route element={<AdminLayout />}>
              <Route index element={<AdminDashboard />} />
              <Route path="courses" element={<AdminCourses />} />
              <Route path="courses/new" element={<AdminCourseEditor />} />
              <Route path="courses/:id" element={<AdminCourseEditor />} />
              <Route path="class-availability" element={<AdminBatches />} />
              <Route path="batches" element={<Navigate to="/admin/class-availability" replace />} />
              <Route path="students" element={<AdminStudents />} />
              <Route path="site-content" element={<AdminSiteContent />} />
              <Route path="home-page" element={<AdminHomePage />} />
              <Route path="gallery" element={<AdminGallery />} />
              <Route path="blog" element={<AdminBlog />} />
              <Route path="reviews" element={<AdminReviews />} />
              <Route path="leads" element={<AdminLeads />} />
              <Route path="orders" element={<AdminOrders />} />
              <Route path="account" element={<AdminAccount />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </main>
      {!isAdmin && <Footer />}
      {!isAdmin && <FloatingContact />}
      {!isAdmin && <CounsellingPopup />}
    </>
  );
}
