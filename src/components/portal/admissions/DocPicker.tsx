'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { inputCls } from './shared';

/** Un documento de la lista general (`id`) o uno escrito solo para esta persona. */
export interface DocChoice { id?: string; label: string; help?: string; modality?: string; required?: boolean }

/** Qué documentos se piden a una persona: se marcan los de la lista y se añaden los que solo le hacen falta a ella. */
export default function DocPicker({ catalog, value, onChange }: { catalog: DocChoice[]; value: DocChoice[]; onChange: (v: DocChoice[]) => void }) {
  const [text, setText] = useState('');
  const has = (d: DocChoice) => value.some((v) => v.id === d.id);
  const own = value.filter((v) => !v.id || !catalog.some((c) => c.id === v.id));
  const need = (d: DocChoice) => (
    <select aria-label={`¿${d.label} es obligatorio?`} value={d.required === false ? 'no' : 'si'} onChange={(e) => onChange(value.map((v) => (v === d ? { ...v, required: e.target.value === 'si' } : v)))} className="h-9 rounded-lg border border-[var(--portal-line-strong)] bg-transparent px-2 text-xs cursor-pointer shrink-0">
      <option value="si">Obligatorio</option>
      <option value="no">Opcional</option>
    </select>
  );
  const add = () => {
    const label = text.trim();
    if (label.length < 2) return;
    onChange([...value, { label, required: true }]);
    setText('');
  };
  return (
    <div className="grid gap-2">
      <ul className="grid gap-1.5">
        {catalog.map((d) => (
          <li key={d.id} className={cn('rounded-xl border flex items-center gap-2 pr-2', has(d) ? 'border-[var(--signal)]' : 'border-[var(--portal-line)] text-white/70')}>
            <label className="min-h-11 flex-1 min-w-0 pl-3.5 flex items-center gap-3 text-sm cursor-pointer">
              <input type="checkbox" checked={has(d)} onChange={() => onChange(has(d) ? value.filter((v) => v.id !== d.id) : [...value, d])} className="accent-[var(--signal)] w-4 h-4 shrink-0" />
              <span className="flex-1 min-w-0">{d.label}</span>
              {d.modality && d.modality !== 'all' && <span className="text-xs text-white/50">{d.modality}</span>}
            </label>
            {has(d) && need(value.find((v) => v.id === d.id)!)}
          </li>
        ))}
        {own.map((d) => (
          <li key={d.id || `n-${d.label}`} className="min-h-11 rounded-xl border border-[var(--signal)] pl-3.5 pr-1 flex items-center gap-3 text-sm">
            <span className="flex-1 min-w-0">{d.label}</span>
            <span className="text-xs text-white/50">solo a esta persona</span>
            {need(d)}
            <button type="button" aria-label={`Quitar ${d.label}`} onClick={() => onChange(value.filter((v) => v !== d))} className="w-10 h-10 grid place-items-center rounded-lg text-white/50 hover:text-white cursor-pointer"><X className="w-4 h-4" aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input
          aria-label="Otro documento"
          className={inputCls}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          placeholder="Añadir otro: carta de motivación, visado…"
          maxLength={120}
        />
        <button type="button" onClick={add} disabled={text.trim().length < 2} className="pn-btn-ghost shrink-0 disabled:opacity-40"><Plus className="w-4 h-4" aria-hidden="true" /> Añadir</button>
      </div>
      {value.length === 0 && <p className="text-xs text-white/55">No se le pedirá ningún documento.</p>}
    </div>
  );
}
