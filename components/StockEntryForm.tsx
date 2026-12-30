import React, { useState } from 'react';
import { QtyStepper } from './QtyStepper';
import { GarmentPicker } from './GarmentPicker';
import { InventoryItem, Lot, LotColorSettings, LotCost, UnitCostItem } from '../types';
import {
  generateId, parseLocalDateInput, formatCurrency, getLocalDateStr,
  buildColorLotLabel, getLotColorForDate, getNextColorBlockStart, getLotColorStyle, formatLotColorCode, isNoColorItem,
  buildCodePrefix, isJewelry, normalizeText,
} from '../utils';

interface StockEntryFormProps {
  inventory: InventoryItem[];
  onSubmit: (lots: Lot[], costs: LotCost[]) => void | Promise<void>;
  unitCosts: UnitCostItem[]; // planchado, empaque... (se configuran en Finanzas)
  lotCosts: LotCost[];
  // Crea en el catálogo las prendas de liquidación que aún no existan (ej. LIQSUE-30).
  onAddInventoryItems?: (items: InventoryItem[]) => void | Promise<void>;
  lotColorSettings: LotColorSettings;
}

interface EntryRow {
  liquidation?: boolean; // va al "canasto" de liquidación de esa prenda (sin color, sin lote que elegir al vender)
  liqPrice?: string; // precio de liquidación (define el código, ej. LIQSUE-30)
  id: string;
  code: string; // InventoryItem.id
  cost?: string; // lo que costó cada prenda
  extras?: Record<string, boolean>; // gastos marcados a mano (sin tocar = según el tipo)
  quantity: number;
}

export const StockEntryForm: React.FC<StockEntryFormProps> = ({ inventory, onSubmit, onAddInventoryItems, lotColorSettings, unitCosts, lotCosts }) => {
  const [saving, setSaving] = useState(false);
  // Joyas: ningún gasto. Oferta, liquidación y Pieza verano: todos menos planchado. Ropa: todos.
  const isOn = (row: EntryRow, u: UnitCostItem): boolean => {
    if (row.extras && u.id in row.extras) return row.extras[u.id];
    const inv = inventory.find((i) => i.id === row.code);
    if (inv && isJewelry(inv)) return false;
    if (row.liquidation || (inv && isNoColorItem(inv))) return !/planch/i.test(u.label);
    return true;
  };
  const lastCost = (invId: string): string => {
    const code = inventory.find((i) => i.id === invId)?.code;
    const last = lotCosts.filter((c) => c.code === code).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return last ? String(last.cost) : '';
  };
  const [isOpen, setIsOpen] = useState(false);
  const [note, setNote] = useState('');
  const [entryDate, setEntryDate] = useState(getLocalDateStr());
  const [rows, setRows] = useState<EntryRow[]>([{ id: generateId(), code: '', quantity: 1 }]);

  // Etiqueta nueva estilo "ROSADO 23/10" (color + fecha), según el ciclo
  // configurado en Lotes por color — reemplaza la vieja etiqueta "ENE03".
  const [asNextBlock, setAsNextBlock] = useState(false);
  const realDateObj = parseLocalDateInput(entryDate);
  // "Exhibir la próxima semana": la entrega toma el color y la fecha del siguiente bloque.
  const nextBlockStart = getNextColorBlockStart(realDateObj, lotColorSettings);
  const useNext = asNextBlock;
  const entryDateObj = useNext ? nextBlockStart : realDateObj;
  const label = buildColorLotLabel(entryDateObj, lotColorSettings);
  const color = getLotColorForDate(entryDateObj, lotColorSettings);

  const totalUnits = rows.reduce((a, r) => a + (r.code && r.quantity > 0 ? r.quantity : 0), 0);
  const addRow = () => setRows([...rows, { id: generateId(), code: '', quantity: 1 }]);
  const removeRow = (id: string) => rows.length > 1 && setRows(rows.filter((r) => r.id !== id));
  const updateRow = (id: string, updates: Partial<EntryRow>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...updates } : r)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const validRows = rows.filter((r) => r.code && r.quantity > 0);
    if (validRows.length === 0) {
      alert('Agrega al menos una prenda con cantidad válida.');
      return;
    }

    const chosenDate = entryDateObj.toISOString();
    const realDate = realDateObj.toISOString();
    const noColorLabel = `SIN COLOR ${formatLotColorCode(realDate)}`;
    const liquidationLabel = `LIQUIDACIÓN ${formatLotColorCode(realDate)}`;
    // Liquidación: cada prenda va a su propia "Liquidación <prenda>" (ej. LIQSUE-30). Si no existe en
    // el catálogo se crea aquí. Al vender no se elige lote: sale del canasto.
    const newCatalog: InventoryItem[] = [];
    const resolveTarget = (r: EntryRow): InventoryItem => {
      const inv = inventory.find((i) => i.id === r.code)!;
      if (!r.liquidation || isNoColorItem(inv)) return inv;
      const price = parseFloat(r.liqPrice || '');
      const code = `LIQ${buildCodePrefix(inv.name)}-${price}`;
      const found = [...inventory, ...newCatalog].find((i) => i.code.toUpperCase() === code.toUpperCase());
      if (found) return found;
      const created: InventoryItem = { id: generateId(), code, name: `Liquidación ${inv.name}`, category: `Liquidación ${inv.category || inv.name}`, basePrice: price };
      newCatalog.push(created);
      return created;
    };
    const missingPrice = validRows.find((r) => { const inv = inventory.find((i) => i.id === r.code); return r.liquidation && inv && !isNoColorItem(inv) && !(parseFloat(r.liqPrice || '') > 0); });
    if (missingPrice) {
      alert('Escribe el precio de liquidación de las prendas marcadas como "Liquidación".');
      return;
    }
    if (validRows.some((r) => !(parseFloat(r.cost ?? '') >= 0))) {
      alert('Escribe el costo de cada prenda (puede ser 0).');
      return;
    }
    const rowLots: Lot[] = validRows.map((r) => {
      const inv = resolveTarget(r);
      const noColor = isNoColorItem(inv);
      // Lo que no lleva color (oferta, liquidación, joyas) siempre cuenta desde que llegó.
      const delayed = useNext && !noColor;
      const lotDate = delayed ? chosenDate : realDate;
      return {
        id: generateId(),
        code: inv.code,
        label: inv.name.toLowerCase().startsWith('liquidaci') ? liquidationLabel : noColor ? noColorLabel : label,
        entryDate: lotDate,
        ...(delayed ? { receivedDate: realDate } : {}),
        quantityIn: r.quantity,
        quantityRemaining: r.quantity,
        note: note.trim(),
        ...(noColor ? {} : { color }),
      };
    });

    // La misma prenda dos veces en la entrega queda como UN lote, con el costo promedio.
    const newLots: Lot[] = [];
    const sums = new Map<string, { cost: number; extras: Map<string, number> }>();
    rowLots.forEach((lot, idx) => {
      const r = validRows[idx];
      let target = newLots.find((l) => l.code === lot.code && l.label === lot.label);
      if (target) { target.quantityIn += lot.quantityIn; target.quantityRemaining += lot.quantityRemaining; }
      else { target = { ...lot }; newLots.push(target); sums.set(target.id, { cost: 0, extras: new Map() }); }
      const s = sums.get(target.id)!;
      s.cost += parseFloat(r.cost!) * r.quantity;
      unitCosts.filter((u) => isOn(r, u)).forEach((u) => s.extras.set(u.label, (s.extras.get(u.label) || 0) + u.amount * r.quantity));
    });
    const now = new Date().toISOString();
    const costs: LotCost[] = newLots.map((l) => {
      const s = sums.get(l.id)!;
      return { id: l.id, code: l.code, label: l.label, cost: s.cost / l.quantityIn, extras: Array.from(s.extras, ([label, total]) => ({ label, amount: total / l.quantityIn })), createdAt: now };
    });

    setSaving(true);
    try {
      if (newCatalog.length > 0) await onAddInventoryItems?.(newCatalog);
      await onSubmit(newLots, costs);
    } catch (err) {
      console.error(err);
      alert('No se pudo guardar la entrega. Revisa tu conexión y que la regla de Firebase del Paso 24 esté publicada.');
      return;
    } finally {
      setSaving(false);
    }
    setRows([{ id: generateId(), code: '', quantity: 1 }]);
    setNote('');
    setEntryDate(getLocalDateStr());
    setAsNextBlock(false);
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="w-full mb-4 bg-[color:var(--brand,#2bb297)]/10 hover:bg-[color:var(--brand,#2bb297)]/20 text-[#1a8a72] font-bold py-2 rounded-lg transition text-sm flex items-center justify-center gap-2 border border-[#2bb297]/30"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
        </svg>
        Registrar Entrega de Mercadería
      </button>
    );
  }

  return (
    <div
        className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
        onMouseDown={(e) => { if (e.target === e.currentTarget) { setIsOpen(false); } }}
      >
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[80vh] overflow-hidden flex flex-col">
        <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              Nueva Entrega de Mercadería
              {totalUnits > 0 && (
                <span className="ml-2 align-middle inline-block px-2.5 py-0.5 rounded-full bg-[#2bb297]/15 text-[#1a8a72] text-xs font-black">
                  {totalUnits} prenda{totalUnits === 1 ? '' : 's'}
                </span>
              )}
            </h2>
            <p className="text-[10px] text-slate-400 font-bold uppercase">
              Lote:{' '}
              <span
                className="inline-block px-2 py-0.5 rounded-full font-black normal-case"
                style={{ backgroundColor: getLotColorStyle(color).bg, color: getLotColorStyle(color).text }}
              >
                {label}
              </span>
              {' '}(según lo elegido abajo)
            </p>
          </div>
          <button onClick={() => setIsOpen(false)} className="text-slate-400 hover:text-slate-600 text-xl leading-none">×</button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto flex flex-col">
          <div className="p-5 space-y-3 flex-1 overflow-y-auto">
            {inventory.length === 0 ? (
              <div className="bg-[#c9a876]/10 border border-[#c9a876]/15 p-4 rounded-xl text-center">
                <p className="text-xs text-[#8a6a3f] font-bold">⚠️ Primero agrega prendas al catálogo.</p>
              </div>
            ) : (
              rows.map((row) => (
                <div key={row.id} className="p-3 bg-slate-50 border border-slate-100 rounded-xl space-y-2">
                  <div className="flex gap-2 items-start">
                    <div className="flex-1 min-w-0">
                      <GarmentPicker
                        compact
                        hideStock
                        placeholder="-- Seleccionar Prenda --"
                        value={row.code}
                        onChange={(id) => updateRow(row.id, { code: id, cost: lastCost(id), extras: undefined })}
                        options={inventory.map((inv) => ({ inv, stock: 0 }))}
                      />
                    </div>
                    {rows.length > 1 && (
                      <button type="button" onClick={() => removeRow(row.id)} className="text-[#8c3a4b]/60 hover:text-[#8c3a4b] p-2" aria-label="Quitar prenda">✕</button>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <QtyStepper size="sm" value={row.quantity} min={1} onChange={(n) => updateRow(row.id, { quantity: n })} />
                    {(() => { const sel = inventory.find((i) => i.id === row.code); if (!sel) return null; return isNoColorItem(sel) ? (
                      <span className="text-[10px] text-slate-400 whitespace-nowrap" title="Oferta, Pieza verano y Joyas no llevan color ni descuento">sin color</span>
                    ) : (
                      <label className="flex items-center gap-1 cursor-pointer" title="Entra sin color, sin descuentos por días y con el precio fijo de su código (ej. SUE-30 = Q30)">
                        <input type="checkbox" className="w-3.5 h-3.5 accent-[#c9a876]" checked={!!row.liquidation} onChange={(e) => updateRow(row.id, { liquidation: e.target.checked })} />
                        <span className={`text-[10px] font-black whitespace-nowrap ${row.liquidation ? 'text-[#8a6a3f]' : 'text-slate-400'}`}>Liquidación</span>
                      </label>
                    ); })()}
                  </div>
                  {row.code && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-200 pt-2">
                      <label className="flex items-center gap-1 text-[10px] font-black text-slate-500 uppercase">Costo c/u Q
                        <input type="number" min="0" step="any" inputMode="decimal" className="w-20 px-2 py-1 border border-[#2bb297]/40 rounded-md text-xs font-black text-right bg-white" value={row.cost ?? ''} onChange={(e) => updateRow(row.id, { cost: e.target.value })} />
                      </label>
                      {unitCosts.map((u) => (
                        <label key={u.id} className="flex items-center gap-1 text-[10px] font-bold text-slate-600 cursor-pointer">
                          <input type="checkbox" className="w-3.5 h-3.5 accent-[#2bb297]" checked={isOn(row, u)} onChange={(e) => updateRow(row.id, { extras: { ...row.extras, [u.id]: e.target.checked } })} />
                          {u.label} {formatCurrency(u.amount)}
                        </label>
                      ))}
                    </div>
                  )}
                  {row.liquidation && (() => { const sel = inventory.find((i) => i.id === row.code); if (!sel || isNoColorItem(sel)) return null; const pr = parseFloat(row.liqPrice || ''); return (
                    <div className="mt-1 flex flex-wrap items-center gap-2 bg-[#c9a876]/10 border border-[#c9a876]/40 rounded-lg px-2.5 py-2">
                      <span className="text-[10px] font-black text-[#8a6a3f] whitespace-nowrap">Precio de liquidación Q</span>
                      <input type="number" min="0" step="any" className="w-20 px-2 py-1 border border-slate-200 rounded-md text-xs font-bold text-right bg-white" value={row.liqPrice || ''} onChange={(e) => updateRow(row.id, { liqPrice: e.target.value })} placeholder="30" />
                      <span className="text-[10px] font-bold text-slate-500">{pr > 0 ? `→ Liquidación ${sel.name} (LIQ${buildCodePrefix(sel.name)}-${pr}). Al vender no se elige lote.` : 'Define el precio y el código de esta liquidación.'}</span>
                    </div>
                  ); })()}
                </div>
              ))
            )}
            <button
              type="button"
              onClick={addRow}
              disabled={inventory.length === 0}
              className="w-full py-2 border-2 border-dashed border-slate-200 rounded-xl text-[10px] font-black text-slate-400 hover:border-[#2bb297] hover:text-[#1a8a72] transition uppercase tracking-widest"
            >
              + Agregar otra prenda a esta entrega
            </button>

            <div>
              <label className="block text-[10px] font-black text-slate-400 uppercase mb-1 ml-1 tracking-widest">
                Fecha de la entrega <span className="text-slate-400 normal-case">(hoy por defecto — cámbiala si estás registrando algo con retraso)</span>
              </label>
              <input
                type="date"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-bold"
                value={entryDate}
                onChange={(e) => { setEntryDate(e.target.value); setAsNextBlock(false); }}
                max={getLocalDateStr()}
              />
              <label className="mt-2 flex items-start gap-2 bg-[#c9a876]/10 border border-[#c9a876]/40 rounded-lg p-2.5 cursor-pointer">
                <input type="checkbox" className="mt-0.5" checked={asNextBlock} onChange={(e) => setAsNextBlock(e.target.checked)} />
                <span className="text-[11px] font-bold text-[#8a6a3f] leading-snug">
                  Empezar a exhibir la próxima semana: etiqueta {buildColorLotLabel(nextBlockStart, lotColorSettings)}. Los días para descuento cuentan desde el {nextBlockStart.getDate()}/{String(nextBlockStart.getMonth() + 1).padStart(2, '0')}/{nextBlockStart.getFullYear()}.
                </span>
              </label>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-400 uppercase mb-1 ml-1 tracking-widest">Nota (opcional)</label>
              <input
                type="text"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ej. Entrega proveedor Juana"
              />
            </div>
          </div>

          <div className="p-4 border-t bg-slate-50 flex gap-2">
            <button type="button" onClick={() => setIsOpen(false)} className="flex-1 px-5 py-2 bg-slate-200 text-slate-600 rounded-lg font-bold text-sm">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={inventory.length === 0 || saving}
              className="flex-1 px-5 py-2 bg-[#2bb297] disabled:bg-slate-300 text-white rounded-lg font-bold text-sm"
            >
              Guardar Entrega
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
