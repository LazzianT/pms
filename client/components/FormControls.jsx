import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

const pad = value => String(value).padStart(2, '0');
const toIso = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const fromIso = value => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};
const startOfMonth = date => new Date(date.getFullYear(), date.getMonth(), 1);
const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const addMonths = (date, months) => new Date(date.getFullYear(), date.getMonth() + months, 1);
const sameDay = (a, b) => !!a && !!b && toIso(a) === toIso(b);
const WEEKDAYS = ['Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb', 'Mg'];
const POPOVER_WIDTH = 296;
const POPOVER_HEIGHT = 380;
const displayFormat = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
const monthFormat = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });
const dayLabelFormat = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

function monthGrid(month) {
  const first = startOfMonth(month);
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, index) => addDays(first, index - offset));
}

function useDismiss(open, rootRef, close) {
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = event => { if (!rootRef.current?.contains(event.target)) close(); };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, rootRef, close]);
}

export function SelectField({ label, name, options, defaultValue, required = false }) {
  const [value, setValue] = useState(defaultValue ?? options[0]?.value ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const reactId = useId();
  const labelId = `${reactId}-label`;
  const listId = `${reactId}-list`;
  const selectedIndex = Math.max(0, options.findIndex(option => option.value === value));
  const selected = options[selectedIndex];
  const close = useMemo(() => () => setOpen(false), []);
  useDismiss(open, rootRef, close);

  function openList() {
    setActive(selectedIndex);
    setOpen(true);
  }
  function choose(index) {
    setValue(options[index].value);
    setOpen(false);
    buttonRef.current?.focus();
  }
  function onKeyDown(event) {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) { event.preventDefault(); openList(); }
      return;
    }
    if (event.key === 'Escape') { event.preventDefault(); close(); buttonRef.current?.focus(); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); setActive(index => (index + 1) % options.length); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(index => (index - 1 + options.length) % options.length); }
    else if (event.key === 'Home') { event.preventDefault(); setActive(0); }
    else if (event.key === 'End') { event.preventDefault(); setActive(options.length - 1); }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(active); }
    else if (event.key === 'Tab') close();
  }

  return <div className={`ui-field ui-select${open ? ' is-open' : ''}`} ref={rootRef}>
    <span className="ui-field-label" id={labelId}>{label}</span>
    <input type="hidden" name={name} value={value} />
    <div className="ui-control">
    <button
      ref={buttonRef}
      type="button"
      className="ui-select-trigger"
      aria-labelledby={`${labelId} ${reactId}-value`}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={listId}
      aria-required={required || undefined}
      aria-activedescendant={open ? `${listId}-${active}` : undefined}
      onClick={() => (open ? close() : openList())}
      onKeyDown={onKeyDown}
    >
      <span id={`${reactId}-value`}>{selected?.label}</span>
      <ChevronDown size={16} aria-hidden="true" className="ui-select-chevron" />
    </button>
    {open && <ul id={listId} role="listbox" className="ui-select-menu" aria-labelledby={labelId}>
      {options.map((option, index) => <li
        key={option.value}
        id={`${listId}-${index}`}
        role="option"
        aria-selected={option.value === value}
        className={`ui-select-option${index === active ? ' is-active' : ''}`}
        style={{ '--i': index }}
        onPointerEnter={() => setActive(index)}
        onPointerDown={event => { event.preventDefault(); choose(index); }}
      >
        <span>{option.label}</span>
        {option.value === value && <Check size={15} aria-hidden="true" />}
      </li>)}
    </ul>}
    </div>
  </div>;
}

export function DateField({ label, name, defaultValue = '', required = false, onChange }) {
  const [value, setValue] = useState(defaultValue || '');
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => startOfMonth(fromIso(value) ?? new Date()));
  const [focused, setFocused] = useState(() => fromIso(value) ?? new Date());
  const [align, setAlign] = useState('start');
  const [vertical, setVertical] = useState('down');
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const gridRef = useRef(null);
  const reactId = useId();
  const labelId = `${reactId}-label`;
  const selectedDate = fromIso(value);
  const today = useMemo(() => new Date(), []);
  const days = useMemo(() => monthGrid(view), [view]);
  const close = useMemo(() => () => setOpen(false), []);
  useDismiss(open, rootRef, close);

  useEffect(() => {
    if (open) gridRef.current?.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  }, [open, focused]);

  function openPicker() {
    const base = selectedDate ?? today;
    const triggerRect = triggerRef.current?.getBoundingClientRect();
    const limit = rootRef.current?.closest('.workspace-modal, .workspace-content')?.getBoundingClientRect().right ?? window.innerWidth;
    setAlign(triggerRect && triggerRect.left + POPOVER_WIDTH > limit - 8 ? 'end' : 'start');
    setVertical(triggerRect && triggerRect.bottom + POPOVER_HEIGHT > window.innerHeight && triggerRect.top > POPOVER_HEIGHT ? 'up' : 'down');
    setView(startOfMonth(base));
    setFocused(base);
    setOpen(true);
  }
  function pick(date) {
    setValue(toIso(date));
    onChange?.(toIso(date));
    setOpen(false);
    triggerRef.current?.focus();
  }
  function moveFocus(next) {
    setFocused(next);
    if (next.getMonth() !== view.getMonth() || next.getFullYear() !== view.getFullYear()) setView(startOfMonth(next));
  }
  function onGridKeyDown(event) {
    const keys = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (event.key in keys) { event.preventDefault(); moveFocus(addDays(focused, keys[event.key])); }
    else if (event.key === 'PageUp') { event.preventDefault(); moveFocus(addMonths(focused, -1)); }
    else if (event.key === 'PageDown') { event.preventDefault(); moveFocus(addMonths(focused, 1)); }
    else if (event.key === 'Home') { event.preventDefault(); moveFocus(addDays(focused, -((focused.getDay() + 6) % 7))); }
    else if (event.key === 'End') { event.preventDefault(); moveFocus(addDays(focused, 6 - ((focused.getDay() + 6) % 7))); }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(focused); }
    else if (event.key === 'Escape') { event.preventDefault(); close(); triggerRef.current?.focus(); }
    else if (event.key === 'Tab') close();
  }

  return <div className={`ui-field ui-date${open ? ' is-open' : ''}`} ref={rootRef}>
    <span className="ui-field-label" id={labelId}>{label}</span>
    <input type="hidden" name={name} value={value} />
    <div className="ui-control">
    <button
      ref={triggerRef}
      type="button"
      className="ui-date-trigger"
      aria-labelledby={`${labelId} ${reactId}-value`}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-required={required || undefined}
      onClick={() => (open ? close() : openPicker())}
      onKeyDown={event => { if (!open && ['ArrowDown', 'Enter', ' '].includes(event.key)) { event.preventDefault(); openPicker(); } }}
    >
      <CalendarGlyph />
      <span id={`${reactId}-value`} className={selectedDate ? '' : 'is-placeholder'}>{selectedDate ? displayFormat.format(selectedDate) : 'Pilih tanggal'}</span>
    </button>
    {open && <div className={`ui-date-popover is-${align} is-${vertical}`} role="dialog" aria-label={`Pilih ${label.toLowerCase()}`}>
      <div className="ui-date-head">
        <button type="button" className="ui-date-nav" aria-label="Bulan sebelumnya" onClick={() => setView(addMonths(view, -1))}><ChevronLeft size={16} aria-hidden="true" /></button>
        <strong aria-live="polite">{monthFormat.format(view)}</strong>
        <button type="button" className="ui-date-nav" aria-label="Bulan berikutnya" onClick={() => setView(addMonths(view, 1))}><ChevronRight size={16} aria-hidden="true" /></button>
      </div>
      <div className="ui-date-weekdays" aria-hidden="true">{WEEKDAYS.map(day => <span key={day}>{day}</span>)}</div>
      <div className="ui-date-grid" role="group" aria-label="Tanggal" ref={gridRef} onKeyDown={onGridKeyDown}>
        {days.map((date, index) => {
          const isFocused = sameDay(date, focused);
          return <button
            key={toIso(date)}
            type="button"
            tabIndex={isFocused ? 0 : -1}
            aria-label={dayLabelFormat.format(date)}
            aria-pressed={sameDay(date, selectedDate)}
            className={[
              date.getMonth() !== view.getMonth() ? 'is-outside' : '',
              sameDay(date, today) ? 'is-today' : '',
              sameDay(date, selectedDate) ? 'is-selected' : '',
            ].join(' ').trim()}
            style={{ '--i': index % 7 }}
            onClick={() => pick(date)}
            onFocus={() => setFocused(date)}
          >{date.getDate()}</button>;
        })}
      </div>
      <p className="ui-date-hint">Gunakan panah untuk memilih tanggal, Enter untuk menyimpan.</p>
    </div>}
    </div>
  </div>;
}

function CalendarGlyph() {
  return <svg className="ui-date-glyph" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>;
}
