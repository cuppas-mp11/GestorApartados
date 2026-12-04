import React, { useEffect, useState } from 'react';

interface QtyStepperProps {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  size?: 'md' | 'sm';
}

// Cantidad con botones − y +. Al tocar el número queda seleccionado, así lo que se
// escribe reemplaza el 1 en vez de quedar "12". Se puede borrar y escribir libremente;
// al salir del campo vuelve al mínimo si quedó vacío.
export const QtyStepper: React.FC<QtyStepperProps> = ({ value, onChange, min = 1, max, disabled, size = 'md' }) => {
  const top = max !== undefined ? Math.max(min, max) : Infinity;
  const [text, setText] = useState(String(value));

  // Si el valor cambia desde afuera (ej. el tope bajó), el campo lo refleja.
  useEffect(() => {
    setText((t) => (parseInt(t, 10) === value ? t : String(value)));
  }, [value]);

  const clamp = (n: number) => Math.max(min, Math.min(top, n));
  const commit = (n: number) => { const v = clamp(n); setText(String(v)); onChange(v); };

  const btn = size === 'sm' ? 'w-7 h-7 text-sm' : 'w-11 h-11 text-xl';
  const input = size === 'sm' ? 'w-10 h-7 text-xs' : 'w-16 h-11 text-sm';
  const btnCls = `${btn} flex-shrink-0 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 font-black leading-none hover:bg-slate-100 active:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition`;

  return (
    <div className="inline-flex items-center gap-1.5">
      <button type="button" aria-label="Menos" disabled={disabled || value <= min} onClick={() => commit(value - 1)} className={btnCls}>−</button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        disabled={disabled}
        value={text}
        onFocus={(e) => { const t = e.target; setTimeout(() => t.select(), 0); }}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '');
          setText(digits);
          if (digits !== '') {
            const n = parseInt(digits, 10);
            const v = clamp(n);
            if (v !== n) setText(String(v));
            onChange(v);
          }
        }}
        onBlur={() => { if (text === '' || parseInt(text, 10) < min) commit(min); }}
        className={`${input} px-1 border border-slate-200 rounded-lg font-bold text-center focus:ring-2 focus:ring-[#2bb297] disabled:opacity-50`}
      />
      <button type="button" aria-label="Más" disabled={disabled || value >= top} onClick={() => commit(value + 1)} className={btnCls}>+</button>
    </div>
  );
};
