import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { MODE_META, coursePath, offersMode, shortTitle } from '../../shared/course.js';

export default function Header() {
  const [open, setOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [courses, setCourses] = useState([]);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Escape closes the mobile menu.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    api.getCourses().then(setCourses).catch(() => setCourses([]));
  }, []);

  // Close the mobile menu whenever the route changes.
  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <>
      <div className="topbar">
        <div className="container">
          <div className="topbar-links">
            <a href="tel:+919810572736">
              <i className="fas fa-phone" aria-hidden="true" /> +91 98105 72736
            </a>
            <a href="mailto:launchpadenglish@gmail.com">
              <i className="fas fa-envelope" aria-hidden="true" /> launchpadenglish@gmail.com
            </a>
          </div>
          <div className="topbar-links">
            <span>
              <i className="fas fa-location-dot" aria-hidden="true" /> Green Park, South Delhi
            </span>
          </div>
        </div>
      </div>

      <header className={`site-header ${scrolled ? 'scrolled' : ''}`}>
        <div className="container">
          <NavLink to="/" className="brand" onClick={() => setOpen(false)} aria-label="Launch Pad English - home">
            {logoFailed ? (
              <span className="brand-badge">LP</span>
            ) : (
              <img
                src="/images/logo-header.webp"
                alt="Launch Pad English"
                className="brand-logo"
                width="210"
                height="44"
                onError={() => setLogoFailed(true)}
              />
            )}
          </NavLink>

          <nav id="site-nav" className={`nav ${open ? 'open' : ''}`} aria-label="Main">
            <NavLink to="/" end onClick={() => setOpen(false)} className={({ isActive }) => (isActive ? 'active' : '')}>
              Home
            </NavLink>
            <NavLink to="/about" onClick={() => setOpen(false)} className={({ isActive }) => (isActive ? 'active' : '')}>
              About
            </NavLink>

            <CourseDropdown mode="online" label="Online Courses" courses={courses} onNavigate={() => setOpen(false)} />
            <CourseDropdown mode="offline" label="Offline Courses" courses={courses} onNavigate={() => setOpen(false)} />

            <NavLink to="/counselling" onClick={() => setOpen(false)} className={({ isActive }) => (isActive ? 'active' : '')}>
              Counselling
            </NavLink>
            <NavLink to="/blog" onClick={() => setOpen(false)} className={({ isActive }) => (isActive ? 'active' : '')}>
              Blogs
            </NavLink>
            <NavLink to="/faqs" onClick={() => setOpen(false)} className={({ isActive }) => (isActive ? 'active' : '')}>
              FAQs
            </NavLink>
            <NavLink to="/contact" onClick={() => setOpen(false)} className={({ isActive }) => (isActive ? 'active' : '')}>
              Contact
            </NavLink>

            <Link to="/#courses" className="btn" onClick={() => setOpen(false)}>
              Enroll Now
            </Link>
          </nav>

          <div className="header-tools">
            <button
              type="button"
              className="nav-toggle"
              onClick={() => setOpen((o) => !o)}
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              aria-controls="site-nav"
            >
              <i className={`fas ${open ? 'fa-xmark' : 'fa-bars'}`} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>
    </>
  );
}

// Click-to-toggle dropdown (works the same on desktop and mobile) listing
// only the courses offered in this mode - online and offline never mix.
// Each item links to that course's own page.
function CourseDropdown({ mode, label, courses, onNavigate }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const location = useLocation();
  const items = courses.filter((c) => offersMode(c, mode));
  const active = location.pathname.startsWith(MODE_META[mode].listingPath);

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        ref.current?.querySelector('.nav-dropdown-trigger')?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // Close when keyboard focus leaves the dropdown.
  function onBlur(e) {
    if (ref.current && !ref.current.contains(e.relatedTarget)) setOpen(false);
  }

  function done() {
    setOpen(false);
    onNavigate();
  }

  return (
    <div className={`nav-dropdown ${open ? 'open' : ''}`} ref={ref} onBlur={onBlur}>
      <button
        type="button"
        className={`nav-dropdown-trigger ${active ? 'active' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={`nav-menu-${mode}`}
      >
        {label} <span className="nav-dropdown-caret">▾</span>
      </button>
      <div className="nav-dropdown-menu" id={`nav-menu-${mode}`}>
        <Link to={MODE_META[mode].listingPath} className="nav-dropdown-all" onClick={done}>
          <i className={`fas ${MODE_META[mode].icon}`} /> All {label}
        </Link>
        {items.map((c) => (
          <Link key={c.slug} to={coursePath(mode, c.slug)} onClick={done}>
            {shortTitle(c.title)}
          </Link>
        ))}
      </div>
    </div>
  );
}
