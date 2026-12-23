import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

/** Closes a popup when you press or tap anywhere outside it. */
function useOutside(ref: React.RefObject<HTMLElement | null>, on: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const h = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) on(); };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, [active]);
}

/**
 * Themed drop-down (replaces the browser's own <select>, which looks different on every phone and
 * pops up in the middle of the screen). Opens right under the field, same on every device.
 */
export function Dropdown({ id, value, options, placeholder = 'Choose…', onChange, autoFocus }: {
  id?: string; value: string; options: { value: string; label: string }[] | string[]; placeholder?: string; onChange: (v: string) => void; autoFocus?: boolean;
}) {
  const items = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(-1);
  const root = useRef<HTMLDivElement>(null), list = useRef<HTMLUListElement>(null);
  const lid = useId();
  useOutside(root, () => setOpen(false), open);
  const cur = items.find((i) => i.value === value);

  useEffect(() => {
    if (!open) return;
    setAct(Math.max(0, items.findIndex((i) => i.value === value)));
    requestAnimationFrame(() => list.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }, [open]);
  useEffect(() => { // keep the highlighted row in view while using the arrow keys
    (list.current?.children[act] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest' });
  }, [act]);

  const pick = (v: string) => { onChange(v); setOpen(false); };
  function key(e: KeyboardEvent) {
    if (!open) { if (['ArrowDown', 'Enter', ' '].includes(e.key)) { e.preventDefault(); setOpen(true); } return; }
    if (e.key === 'Escape') { setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setAct((a) => Math.min(items.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAct((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (items[act]) pick(items[act].value); }
    else if (e.key.length === 1) { const i = items.findIndex((x) => x.label.toLowerCase().startsWith(e.key.toLowerCase())); if (i >= 0) setAct(i); }
  }

  return (
    <div className={`dd${open ? ' open' : ''}`} ref={root}>
      <button type="button" id={id} className={`dd-btn${cur ? '' : ' empty'}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={lid}
        autoFocus={autoFocus} onClick={() => setOpen((o) => !o)} onKeyDown={key}>
        <span>{cur ? cur.label : placeholder}</span>
        <i className="dd-caret" aria-hidden />
      </button>
      {open && (
        <ul className="dd-list" id={lid} role="listbox" ref={list}>
          {items.map((it, i) => (
            <li key={it.value} role="option" aria-selected={it.value === value} className={`${i === act ? 'act' : ''}${it.value === value ? ' sel' : ''}`}
              onPointerEnter={() => setAct(i)} onClick={() => pick(it.value)}>{it.label}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
