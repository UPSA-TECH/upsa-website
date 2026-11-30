'use client';

import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { MONTHS, currentMonth, formatMonth, spokenMonth, thisYear } from '../_lib/dates';

// Shared by both pickers: a field button that opens a small grid pop-up. The
// pop-up is drawn in the portal root with position: fixed, so a scrolling
// modal can't clip it, and follows its field while anything scrolls.

const GAP = 6;

// Drawn inside the portal root so it keeps the portal's colours and fonts.
function portalRoot(field: HTMLElement | null): HTMLElement {
  return (field?.closest('.portal-root') as HTMLElement | null) ?? document.body;
}
const EDGE = 8;

function usePopup(open: boolean, close: () => void, fieldRef: RefObject<HTMLButtonElement | null>) {
  const popRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const field = fieldRef.current;
      const pop = popRef.current;
      if (!field || !pop) return;
      const r = field.getBoundingClientRect();
      const { width, height } = pop.getBoundingClientRect();
      const below = r.bottom + GAP;
      const top = below + height > window.innerHeight - EDGE && r.top - GAP - height > EDGE ? r.top - GAP - height : below;
      const left = Math.min(Math.max(r.left, EDGE), window.innerWidth - width - EDGE);
      pop.style.top = `${Math.max(top, EDGE)}px`;
      pop.style.left = `${Math.max(left, EDGE)}px`;
      pop.style.visibility = 'visible';
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, fieldRef]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!popRef.current?.contains(target) && !fieldRef.current?.contains(target)) close();
    };
    // Captured on window so Escape closes only the picker, not a modal around it.
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
      fieldRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, close, fieldRef]);

  return popRef;
}

type Cell = { key: string; label: string; spoken: string; disabled: boolean; selected: boolean; marked: boolean; onPick: () => void };

function Popup({
  root,
  popRef,
  fieldRef,
  label,
  heading,
  prev,
  next,
  cells,
  onClear,
  onClose,
}: {
  root: HTMLElement;
  popRef: RefObject<HTMLDivElement | null>;
  fieldRef: RefObject<HTMLButtonElement | null>;
  label: string;
  heading: string;
  prev: { label: string; disabled: boolean; onClick: () => void };
  next: { label: string; disabled: boolean; onClick: () => void };
  cells: Cell[];
  onClear?: () => void;
  onClose: () => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);

  // Start on the chosen cell, or the first one that can be picked.
  useEffect(() => {
    const buttons = Array.from(gridRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    (buttons.find(b => b.getAttribute('aria-pressed') === 'true' && !b.disabled) ?? buttons.find(b => !b.disabled))?.focus();
  }, []);

  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
    if (e.key === 'PageUp' && !prev.disabled) { e.preventDefault(); prev.onClick(); return; }
    if (e.key === 'PageDown' && !next.disabled) { e.preventDefault(); next.onClick(); return; }
    const step = steps[e.key];
    if (!step) return;
    e.preventDefault();
    const buttons = Array.from(gridRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    let i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    for (i += step; i >= 0 && i < buttons.length; i += step) {
      if (!buttons[i].disabled) {
        buttons[i].focus();
        return;
      }
    }
  }

  // Leaving the pop-up with Tab closes it, like clicking outside.
  function onBlur(e: FocusEvent<HTMLDivElement>) {
    const to = e.relatedTarget as Node | null;
    if (to && !popRef.current?.contains(to) && !fieldRef.current?.contains(to)) onClose();
  }

  return createPortal(
    <div ref={popRef} className="picker-pop" role="dialog" aria-label={label} onBlur={onBlur} style={{ visibility: 'hidden' }}>
      <div className="picker-head">
        <button type="button" className="picker-nav" onClick={prev.onClick} disabled={prev.disabled} aria-label={prev.label}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <span className="picker-title" aria-live="polite">{heading}</span>
        <button type="button" className="picker-nav" onClick={next.onClick} disabled={next.disabled} aria-label={next.label}>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
      <div ref={gridRef} className="picker-grid" onKeyDown={onGridKey}>
        {cells.map(cell => (
          <button
            key={cell.key}
            type="button"
            className={`picker-cell${cell.selected ? ' selected' : ''}${cell.marked ? ' marked' : ''}`}
            disabled={cell.disabled}
            aria-pressed={cell.selected}
            aria-label={cell.spoken}
            onClick={cell.onPick}
          >
            {cell.label}
          </button>
        ))}
      </div>
      {onClear && (
        <div className="picker-foot">
          <button type="button" className="picker-clear" onClick={onClear}>Clear</button>
        </div>
      )}
    </div>,
    root
  );
}

function Field({
  id,
  fieldRef,
  open,
  disabled,
  text,
  placeholder,
  describedBy,
  onToggle,
}: {
  id?: string;
  fieldRef: RefObject<HTMLButtonElement | null>;
  open: boolean;
  disabled?: boolean;
  text: string;
  placeholder: string;
  describedBy?: string;
  onToggle: () => void;
}) {
  return (
    <button
      ref={fieldRef}
      id={id}
      type="button"
      className={`picker-field${text ? '' : ' empty'}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={onToggle}
    >
      <span>{text || placeholder}</span>
      <CalendarDays size={16} aria-hidden="true" />
    </button>
  );
}

type Common = {
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  /** Shows a Clear button in the pop-up, for optional fields. */
  clearable?: boolean;
  describedBy?: string;
};

/** Pick a month: the value is "YYYY-MM" (or ""), shown as "Nov 2026". */
export function MonthYearPicker({
  value,
  onChange,
  min,
  max,
  placeholder = 'Choose month',
  clearable,
  ...field
}: Common & { value: string; onChange: (month: string) => void; min?: string; max?: string }) {
  const [open, setOpen] = useState(false);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [year, setYear] = useState(thisYear());
  const fieldRef = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const popRef = usePopup(open, close, fieldRef);
  const minYear = min ? Number(min.slice(0, 4)) : -Infinity;
  const maxYear = max ? Number(max.slice(0, 4)) : Infinity;
  const today = currentMonth();

  function toggle() {
    if (!open) {
      setRoot(portalRoot(fieldRef.current));
      const start = value ? Number(value.slice(0, 4)) : thisYear();
      setYear(Math.min(Math.max(start, minYear), maxYear));
    }
    setOpen(o => !o);
  }

  function pick(month: string) {
    onChange(month);
    setOpen(false);
    fieldRef.current?.focus();
  }

  const cells: Cell[] = MONTHS.map((label, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`;
    return {
      key: month,
      label,
      spoken: spokenMonth(month),
      disabled: Boolean((min && month < min) || (max && month > max)),
      selected: month === value,
      marked: month === today,
      onPick: () => pick(month),
    };
  });

  return (
    <>
      <Field {...field} fieldRef={fieldRef} open={open} text={formatMonth(value)} placeholder={placeholder} onToggle={toggle} />
      {open && root && (
        <Popup
          root={root}
          popRef={popRef}
          fieldRef={fieldRef}
          label="Choose a month"
          heading={String(year)}
          prev={{ label: 'Previous year', disabled: year - 1 < minYear, onClick: () => setYear(y => y - 1) }}
          next={{ label: 'Next year', disabled: year + 1 > maxYear, onClick: () => setYear(y => y + 1) }}
          cells={cells}
          onClear={clearable && value ? () => pick('') : undefined}
          onClose={close}
        />
      )}
    </>
  );
}

const PAGE = 12;

/** Pick a year: the value is "YYYY" (or ""). */
export function YearPicker({
  value,
  onChange,
  min,
  max,
  placeholder = 'Choose year',
  clearable,
  ...field
}: Common & { value: string; onChange: (year: string) => void; min?: number; max?: number }) {
  const [open, setOpen] = useState(false);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [first, setFirst] = useState(thisYear() - 5);
  const fieldRef = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const popRef = usePopup(open, close, fieldRef);
  const lo = min ?? -Infinity;
  const hi = max ?? Infinity;
  const now = thisYear();

  function toggle() {
    if (!open) {
      setRoot(portalRoot(fieldRef.current));
      const around = value ? Number(value) : Math.min(Math.max(now, lo), hi);
      // Keep the page inside the allowed range when it's narrow.
      let start = around - 5;
      if (Number.isFinite(hi)) start = Math.min(start, hi - PAGE + 1);
      if (Number.isFinite(lo)) start = Math.max(start, lo);
      setFirst(start);
    }
    setOpen(o => !o);
  }

  function pick(year: string) {
    onChange(year);
    setOpen(false);
    fieldRef.current?.focus();
  }

  const cells: Cell[] = Array.from({ length: PAGE }, (_, i) => {
    const year = first + i;
    return {
      key: String(year),
      label: String(year),
      spoken: String(year),
      disabled: year < lo || year > hi,
      selected: String(year) === value,
      marked: year === now,
      onPick: () => pick(String(year)),
    };
  });

  return (
    <>
      <Field {...field} fieldRef={fieldRef} open={open} text={value} placeholder={placeholder} onToggle={toggle} />
      {open && root && (
        <Popup
          root={root}
          popRef={popRef}
          fieldRef={fieldRef}
          label="Choose a year"
          heading={`${first} – ${first + PAGE - 1}`}
          prev={{ label: 'Earlier years', disabled: first - 1 < lo, onClick: () => setFirst(f => f - PAGE) }}
          next={{ label: 'Later years', disabled: first + PAGE > hi, onClick: () => setFirst(f => f + PAGE) }}
          cells={cells}
          onClear={clearable && value ? () => pick('') : undefined}
          onClose={close}
        />
      )}
    </>
  );
}

