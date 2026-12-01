import React, { useId, useState } from 'react';

// Accessible accordion: each question is a real <button> with aria-expanded /
// aria-controls, each answer a labelled region. Height animates with a CSS
// grid-rows transition (no JS measuring), disabled under reduced motion.
// items: [{ q, a, note? }]
export default function Accordion({ items, headingLevel = 3, className = '' }) {
  const [open, setOpen] = useState(null);
  const baseId = useId();
  const H = `h${headingLevel}`;
  return (
    <div className={`accordion ${className}`}>
      {items.map((item, i) => {
        const isOpen = open === i;
        const btnId = `${baseId}-q${i}`;
        const panelId = `${baseId}-a${i}`;
        return (
          <div className={`accordion-item ${isOpen ? 'open' : ''}`} key={i}>
            <H className="accordion-heading">
              <button
                type="button"
                id={btnId}
                className="accordion-trigger"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen(isOpen ? null : i)}
              >
                <span>{item.q}</span>
                <span className="accordion-icon" aria-hidden="true" />
              </button>
            </H>
            <div id={panelId} role="region" aria-labelledby={btnId} className="accordion-panel">
              <div className="accordion-panel-inner">
                <div className="accordion-body">
                  {item.a}
                  {item.note && <div className="accordion-note">{item.note}</div>}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
