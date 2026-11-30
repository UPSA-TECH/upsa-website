'use client';

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * A row of member cards that scrolls sideways: arrows on desktop, swipe on
 * touch screens. An arrow only shows when there's more in its direction.
 */
export default function MemberRow({ children, label }: { children: ReactNode; label: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const measure = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 2);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  // ResizeObserver also fires once on observe, which sets the first state.
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  function scrollBy(direction: 1 | -1) {
    const el = trackRef.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: reduce ? 'auto' : 'smooth' });
  }

  return (
    <div className="member-row">
      <div ref={trackRef} className="member-row-track" role="list" aria-label={label} onScroll={measure}>
        {Children.map(children, child => (
          <div className="member-row-item" role="listitem">{child}</div>
        ))}
      </div>
      {canPrev && (
        <button type="button" className="member-row-arrow prev" onClick={() => scrollBy(-1)} aria-label="Show previous members">
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
      )}
      {canNext && (
        <button type="button" className="member-row-arrow next" onClick={() => scrollBy(1)} aria-label="Show more members">
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
