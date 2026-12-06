import React, { useState } from 'react';
import { getLotColorStyle } from '../utils';

export interface LotPickerOption {
  id: string;
  label: string;        // "ROSADO 23/10"
  color?: string;       // color del lote (si tiene)
  priceText: string;    // "Q35.00 → Q30.00 (Última oportunidad)"
  available: number;
  disabled?: boolean;
}

interface LotPickerProps {
  options: LotPickerOption[];
  value: string;
  onChange: (id: string) => void;
  accent?: boolean;
  availableLabel?: string;
}

// Lista de lotes propia del sistema (no la del teléfono): en el celular las listas nativas
// ignoran los colores y salen oscuras; esta se ve igual en todos los aparatos y cada lote
// conserva su color.
export const LotPicker: React.FC<LotPickerProps> = ({ options, value, onChange, accent = true, availableLabel = 'disponible' }) => {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === value);
  const sel = selected ? getLotColorStyle(selected.color) : null;

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`w-full flex items-center justify-between gap-2 px-3 py-3 rounded-lg text-sm font-bold text-left bg-white ${accent ? 'border-2 border-[#2bb297]/40' : 'border border-slate-200'}`}
      >
        {selected && sel ? (
          <span className="flex items-center gap-2 min-w-0">
            <span className="px-2.5 py-1 rounded-full text-xs font-black uppercase tracking-wide whitespace-nowrap" style={{ background: sel.bg, color: sel.text }}>{selected.label}</span>
            <span className="text-xs text-slate-500 truncate">{selected.priceText}</span>
          </span>
        ) : (
          <span className="text-slate-400">-- Elegir lote --</span>
        )}
        <span className={`text-slate-400 text-xs transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
      </button>

      {open && (
        <div className="mt-1.5 border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
          {options.map((o) => {
            const st = getLotColorStyle(o.color);
            const isSel = o.id === value;
            return (
              <button
                key={o.id}
                type="button"
                disabled={o.disabled}
                onClick={() => { onChange(o.id); setOpen(false); }}
                className={`w-full text-left px-3 py-3 border-b border-slate-100 last:border-b-0 transition ${o.disabled ? 'opacity-40 cursor-not-allowed' : 'hover:brightness-95 active:brightness-90'}`}
                style={{ background: st.bg, color: st.text }}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black uppercase tracking-wide">{isSel ? '✓ ' : ''}{o.label}</span>
                  <span className="text-xs font-bold whitespace-nowrap">{availableLabel}: {o.available}</span>
                </span>
                <span className="block text-xs font-bold opacity-90 mt-0.5">{o.priceText}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
