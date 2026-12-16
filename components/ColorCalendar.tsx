import React, { useState } from 'react';
import { LotColorSettings } from '../types';
import { getActiveLotColors, getLotColorStyle, parseLocalDateInput } from '../utils';

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fmt = (d: Date) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
const fmtShort = (d: Date) => `${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`;

// Calendario de colores: qué color le toca a cada semana (bloques de 7 días desde la fecha
// del primer lote), para tener las etiquetas listas con anticipación.
export const ColorCalendar: React.FC<{ settings: LotColorSettings }> = ({ settings }) => {
  const [open, setOpen] = useState(false);
  const colors = getActiveLotColors(settings);
  if (colors.length === 0) return null;

  const first = parseLocalDateInput(settings.firstLotDate);
  first.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const DAY = 86400000;
  const currentWeek = Math.floor((today.getTime() - first.getTime()) / (7 * DAY));
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const w = currentWeek + i;
    const start = new Date(first.getTime() + w * 7 * DAY);
    start.setHours(12, 0, 0, 0);
    const end = new Date(start.getTime() + 6 * DAY);
    const prep = new Date(start.getTime() - 7 * DAY);
    const color = colors[((w % colors.length) + colors.length) % colors.length];
    return { w, start, end, prep, color, isCurrent: i === 0, daysUntil: Math.round((start.getTime() - today.getTime()) / DAY) };
  });
  const next = weeks[1];

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-full mb-4 bg-white hover:bg-slate-50 text-slate-700 font-medium py-2 rounded-lg transition text-sm flex items-center justify-center gap-2 border border-slate-300"
      >
        Calendario de colores
        <span className="inline-flex items-center gap-1 text-[11px] font-black">
          · sigue
          <span className="px-2 py-0.5 rounded-full" style={{ backgroundColor: getLotColorStyle(next.color).bg, color: getLotColorStyle(next.color).text }}>{next.color}</span>
          {fmtShort(next.start)}
        </span>
      </button>
      {open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[85vh] overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-100 bg-slate-50 flex justify-between items-start">
              <div>
                <h2 className="text-lg font-black text-slate-800">Calendario de colores</h2>
                <p className="text-[11px] font-bold text-slate-400 mt-0.5">Cada semana empieza el {DAYS[first.getDay()]}. Todo lote que entre esa semana lleva ese color.</p>
              </div>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600 text-xl leading-none">×</button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2">
              {weeks.map((x) => {
                const st = getLotColorStyle(x.color);
                return (
                  <div key={x.w} className={`rounded-xl border p-3 flex items-center gap-3 ${x.isCurrent ? 'border-[#2bb297] bg-[#2bb297]/5' : 'border-slate-200'}`}>
                    <div className="px-3 py-2 rounded-lg text-xs font-black w-24 text-center shrink-0" style={{ backgroundColor: st.bg, color: st.text }}>{x.color}</div>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-slate-800 capitalize">{fmt(x.start)} → {fmtShort(x.end)}</p>
                      <p className="text-[11px] font-bold text-slate-400">
                        {x.isCurrent ? 'Semana actual' : x.daysUntil === 1 ? 'Empieza mañana' : `Empieza en ${x.daysUntil} días`}
                        {!x.isCurrent && x.prep.getTime() >= today.getTime() - DAY ? ` · etiquetas listas antes del ${fmtShort(x.prep)}` : ''}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
