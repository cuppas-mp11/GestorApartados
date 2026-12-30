import React, { useState } from 'react';
import { LotCost, UnitCostItem } from '../types';
import { formatCurrency, getLotCostExtras } from '../utils';

// Corrige costos ya ingresados (solo administradora). Las ventas de esos lotes se recalculan solas.
export const LotCostsCard: React.FC<{ costs: LotCost[]; unitCosts: UnitCostItem[]; onSave: (c: LotCost) => Promise<void> }> = ({ costs, unitCosts, onSave }) => {
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<{ id: string; cost: string; extras: LotCost['extras'] } | null>(null);
  const [error, setError] = useState('');
  const term = q.trim().toLowerCase();
  const list = [...costs].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter((c) => !term || `${c.code} ${c.label}`.toLowerCase().includes(term)).slice(0, 15);

  const save = async (c: LotCost) => {
    const cost = parseFloat(edit!.cost);
    if (!(cost >= 0)) { setError('Escribe un costo válido.'); return; }
    try { await onSave({ ...c, cost, extras: edit!.extras }); setEdit(null); setError(''); }
    catch (e) { console.error(e); setError('No se pudo guardar.'); }
  };

  return (
    <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-2">
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Costos ingresados por lote</p>
      {costs.length === 0 ? (
        <p className="text-[11px] font-bold text-slate-400">Aparecerán aquí al registrar la próxima entrega de mercadería.</p>
      ) : (
        <input className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs" placeholder="Buscar código o lote…" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {list.map((c) => (
        <div key={c.id} className="border border-slate-200 rounded-xl px-3 py-2">
          <div className="flex justify-between gap-2 text-xs">
            <span className="font-bold text-slate-700">{c.code} <span className="text-slate-400">· {c.label}</span></span>
            <button type="button" className="font-black text-[#1a8a72] whitespace-nowrap" onClick={() => { setError(''); setEdit(edit?.id === c.id ? null : { id: c.id, cost: String(c.cost), extras: c.extras }); }}>
              {formatCurrency(c.cost)} + {formatCurrency(getLotCostExtras(c))} ✎
            </button>
          </div>
          {edit?.id === c.id && (
            <div className="mt-2 space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase block">Costo c/u (Q)
                <input type="number" min="0" step="any" className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-sm font-bold" value={edit.cost} onChange={(e) => setEdit({ ...edit, cost: e.target.value })} />
              </label>
              <div className="flex flex-wrap gap-3">
                {Array.from(new Set([...unitCosts.map((u) => u.label), ...c.extras.map((x) => x.label)])).map((label) => {
                  const on = edit.extras.some((x) => x.label === label);
                  const amount = c.extras.find((x) => x.label === label)?.amount ?? unitCosts.find((u) => u.label === label)?.amount ?? 0;
                  return (
                    <label key={label} className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                      <input type="checkbox" checked={on} onChange={() => setEdit({ ...edit, extras: on ? edit.extras.filter((x) => x.label !== label) : [...edit.extras, { label, amount }] })} />
                      {label} {formatCurrency(amount)}
                    </label>
                  );
                })}
              </div>
              {error && <p className="text-[11px] font-bold text-[#8c3a4b]">{error}</p>}
              <button type="button" onClick={() => save(c)} className="w-full py-2 bg-[#2bb297] text-white text-xs font-black rounded-lg uppercase">Guardar</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
