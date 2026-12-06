import React, { useMemo, useState } from 'react';
import { Customer, InventoryItem, Lot, LotColorSettings, ReturnItem, ReturnRecord, UserRole } from '../types';
import { formatCurrency, formatDate, getEffectivePriceForLot, getLotColorStyle, normalizeText } from '../utils';
import { LotPicker } from './LotPicker';
import { QtyStepper } from './QtyStepper';
import { confirmDialog } from './ConfirmDialog';

interface Props {
  customers: Customer[];
  inventory: InventoryItem[];
  lots: Lot[];
  returns: ReturnRecord[];
  role: UserRole;
  lotColorSettings: LotColorSettings;
  onRegister: (data: {
    customerId?: string;
    newCustomer?: { name: string; phone: string };
    reason: string;
    authorizedBy: string;
    items: Omit<ReturnItem, 'status'>[];
  }) => Promise<void>;
  onReportDamage: (data: { reason: string; items: Omit<ReturnItem, 'status'>[] }) => Promise<void>;
  onResolve: (returnId: string, itemId: string, decision: { type: 'REENTER_ORIGINAL' | 'REENTER_NEW' | 'DISCARD'; note: string }) => Promise<void>;
}

interface DraftLine {
  key: string;
  code: string;
  name: string;
  lotId: string;
  quantity: number;
  credit: string; // texto, lo que pagó por cada una
}

const LEGACY_LOT_PREFIX = '__legacy__';

const LotChip: React.FC<{ label: string; color?: string }> = ({ label, color }) => {
  const b = getLotColorStyle(color);
  return <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase whitespace-nowrap" style={{ backgroundColor: b.bg, color: b.text }}>{label}</span>;
};

const statusBadge = (i: ReturnItem) => {
  if (i.status === 'PENDING_REVIEW') return <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Por revisar</span>;
  if (i.status === 'REENTERED') return <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">Reingresada</span>;
  return <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">Desechada</span>;
};

export const ReturnsPanel: React.FC<Props> = ({ customers, inventory, lots, returns, role, lotColorSettings, onRegister, onReportDamage, onResolve }) => {
  const isAdmin = role === 'admin';

  // ---------- formulario ----------
  const [mode, setMode] = useState<null | 'RETURN' | 'DAMAGE'>(null);
  const open = mode !== null;
  const isDamage = mode === 'DAMAGE';
  const setOpen = (v: boolean) => { if (!v) setMode(null); };
  const [authorizedBy, setAuthorizedBy] = useState('');
  const [custSearch, setCustSearch] = useState('');
  const [custId, setCustId] = useState('');
  const [isNew, setIsNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [garmentSearch, setGarmentSearch] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const custMatches = useMemo(() => {
    const q = normalizeText(custSearch.trim());
    if (!q) return [];
    return customers.filter((c) => normalizeText(c.name).includes(q) || normalizeText(c.code).includes(q) || c.phone.includes(q)).slice(0, 5);
  }, [custSearch, customers]);
  const selectedCust = customers.find((c) => c.id === custId);

  const garmentMatches = useMemo(() => {
    const q = normalizeText(garmentSearch.trim());
    if (!q) return [];
    return inventory
      .filter((i) => normalizeText(i.code).includes(q) || normalizeText(i.name).includes(q))
      .filter((i) => !isDamage || lots.some((l) => l.code === i.code && l.quantityRemaining > 0))
      .slice(0, 6);
  }, [garmentSearch, inventory, lots, isDamage]);

  const lotsFor = (code: string): Lot[] => {
    const real = lots.filter((l) => l.code === code).sort((a, b) => new Date(b.entryDate).getTime() - new Date(a.entryDate).getTime());
    // Una devolución puede ser de una prenda que ya no tiene lotes (se agotó): se ofrece "ANTERIOR".
    if (real.length === 0 && !isDamage) {
      return [{ id: LEGACY_LOT_PREFIX + code, code, label: 'ANTERIOR', entryDate: '2025-01-01T12:00:00.000Z', quantityIn: 0, quantityRemaining: 0 }];
    }
    // Una prenda dañada tiene que estar en el estante: solo lotes con unidades.
    return isDamage ? real.filter((l) => l.quantityRemaining > 0) : real;
  };

  const priceFor = (code: string, lotId: string): number => {
    const lot = lots.find((l) => l.id === lotId);
    const item = inventory.find((i) => i.code === code);
    if (!lot || !item) return item?.basePrice || 0;
    return getEffectivePriceForLot(lot, item.basePrice, lotColorSettings);
  };

  const addGarment = (item: InventoryItem) => {
    const ls = lotsFor(item.code);
    const lotId = ls[0]?.id || '';
    setLines((cur) => [...cur, { key: Math.random().toString(36).slice(2), code: item.code, name: item.name, lotId, quantity: 1, credit: isDamage ? '0' : String(lotId ? priceFor(item.code, lotId) : item.basePrice) }]);
    setGarmentSearch('');
  };

  const updateLine = (key: string, patch: Partial<DraftLine>) => setLines((cur) => cur.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const total = lines.reduce((a, l) => a + (parseFloat(l.credit) || 0) * l.quantity, 0);

  const reset = () => {
    setCustSearch(''); setCustId(''); setIsNew(false); setNewName(''); setNewPhone('');
    setLines([]); setGarmentSearch(''); setReason(''); setAuthorizedBy(''); setError('');
  };

  const buildItems = () =>
    lines.map((l) => {
      const lot = lots.find((x) => x.id === l.lotId) || { id: l.lotId, label: 'ANTERIOR', color: undefined };
      return {
        id: l.key, code: l.code, name: l.name, quantity: l.quantity,
        lotId: lot.id, lotLabel: lot.label, ...(lot.color ? { lotColor: lot.color } : {}),
        creditPerUnit: isDamage ? 0 : Math.round((parseFloat(l.credit) || 0) * 100) / 100,
      };
    });

  const submit = async () => {
    setError('');
    if (!isDamage) {
      if (!isNew && !selectedCust) return setError('Elige a la clienta o regístrala como nueva.');
      if (isNew && newName.trim().length < 2) return setError('Escribe el nombre de la clienta.');
      if (isNew && !/^\d{8}$/.test(newPhone)) return setError('El teléfono debe tener 8 números.');
    }
    if (lines.length === 0) return setError(isDamage ? 'Agrega la prenda dañada.' : 'Agrega la prenda que devolvió.');
    for (const l of lines) {
      if (!l.lotId) return setError(`Elige el lote de "${l.name}".`);
      if (!isDamage && !(parseFloat(l.credit) > 0)) return setError(`Escribe cuánto pagó la clienta por "${l.name}".`);
    }
    if (isDamage) {
      if (reason.trim().length < 3) return setError('Describe qué tiene dañada la prenda.');
    } else {
      if (reason.trim().length < 3) return setError('Escribe el motivo de la devolución.');
      if (authorizedBy.trim().length < 2) return setError('Escribe quién autorizó la devolución.');
    }

    const who = isNew ? newName.trim() : selectedCust?.name;
    const msg = isDamage
      ? '¿Reportar la prenda dañada? Saldrá del stock de su lote y quedará por revisar.'
      : `¿Registrar la devolución de ${who}? Se le acreditarán ${formatCurrency(total)} como saldo a favor (no se devuelve efectivo) y las prendas quedarán por revisar.`;
    if (!(await confirmDialog(msg, { confirmLabel: isDamage ? 'Reportar' : 'Registrar devolución' }))) return;

    setSaving(true);
    try {
      if (isDamage) {
        await onReportDamage({ reason, items: buildItems() });
      } else {
        await onRegister({
          customerId: isNew ? undefined : selectedCust!.id,
          newCustomer: isNew ? { name: newName.trim(), phone: newPhone } : undefined,
          reason,
          authorizedBy,
          items: buildItems(),
        });
      }
      reset();
      setMode(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  // ---------- revisión (admin) ----------
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState('');
  const [reviewError, setReviewError] = useState('');

  const pending = returns.flatMap((r) => r.items.filter((i) => i.status === 'PENDING_REVIEW').map((i) => ({ r, i })));

  const resolve = async (r: ReturnRecord, i: ReturnItem, type: 'REENTER_ORIGINAL' | 'REENTER_NEW' | 'DISCARD') => {
    setReviewError('');
    const note = (notes[i.id] || '').trim();
    if (type === 'DISCARD' && note.length < 3) return setReviewError('Para desechar, escribe el motivo (ej. rota, manchada).');
    const msg =
      type === 'DISCARD' ? `¿Desechar ${i.quantity}× ${i.name}? Queda como pérdida y no vuelve al inventario.`
      : type === 'REENTER_ORIGINAL' ? `¿Devolver ${i.quantity}× ${i.name} a su lote original (${i.lotLabel})?`
      : `¿Ingresar ${i.quantity}× ${i.name} en un lote nuevo con la fecha de hoy?`;
    if (!(await confirmDialog(msg, { danger: type === 'DISCARD', confirmLabel: 'Confirmar' }))) return;
    setBusyKey(i.id);
    try {
      await onResolve(r.id, i.id, { type, note });
    } catch (e) {
      setReviewError(e instanceof Error ? e.message : 'No se pudo guardar la decisión.');
    } finally {
      setBusyKey('');
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      {/* ---------- por revisar (solo admin) ---------- */}
      {isAdmin && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-1">Prendas por revisar</h2>
          <p className="text-xs text-slate-400 font-bold mb-4">Revisa cada prenda devuelta o reportada y decide qué hacer con ella.</p>
          {pending.length === 0 ? (
            <p className="text-sm text-slate-400 font-bold text-center py-4">No hay prendas por revisar.</p>
          ) : (
            <div className="space-y-3">
              {pending.map(({ r, i }) => (
                <div key={i.id} className="border border-amber-200 bg-amber-50/40 rounded-xl p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-black text-slate-800"><span className="text-[#1a8a72]">{i.quantity}×</span> {i.name}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="text-[9px] font-black text-slate-400 bg-white border border-slate-200 rounded px-1">{i.code}</span>
                        <LotChip label={i.lotLabel} color={i.lotColor} />
                      </div>
                      <p className="text-[11px] text-slate-500 font-bold mt-1">
                        {r.kind === 'DAMAGE' ? `Prenda dañada #${r.correlative} · ${formatDate(r.date)}` : `Devolución #${r.correlative} · ${formatDate(r.date)} · ${r.customerName}`}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{r.kind === 'DAMAGE' ? 'Daño' : 'Motivo'}: {r.reason}{r.authorizedBy ? ` · autorizó ${r.authorizedBy}` : ''}</p>
                    </div>
                    {r.kind !== 'DAMAGE' && <span className="text-xs font-black text-slate-500 whitespace-nowrap">{formatCurrency(i.creditPerUnit * i.quantity)}</span>}
                  </div>
                  <input
                    type="text"
                    placeholder="Nota (ej. buen estado, rota, manchada)"
                    className="w-full mt-3 px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium bg-white"
                    value={notes[i.id] || ''}
                    onChange={(e) => setNotes((n) => ({ ...n, [i.id]: e.target.value }))}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">
                    <button disabled={busyKey === i.id} onClick={() => resolve(r, i, 'REENTER_ORIGINAL')} className="px-2 py-2.5 rounded-lg text-xs font-black bg-white border border-[#2bb297]/50 text-[#1a8a72] hover:bg-[#2bb297]/5">Volver a su lote</button>
                    <button disabled={busyKey === i.id} onClick={() => resolve(r, i, 'REENTER_NEW')} className="px-2 py-2.5 rounded-lg text-xs font-black bg-white border border-[#2bb297]/50 text-[#1a8a72] hover:bg-[#2bb297]/5">Lote nuevo (hoy)</button>
                    <button disabled={busyKey === i.id} onClick={() => resolve(r, i, 'DISCARD')} className="px-2 py-2.5 rounded-lg text-xs font-black bg-white border border-rose-200 text-rose-700 hover:bg-rose-50">Desechar</button>
                  </div>
                </div>
              ))}
              {reviewError && <p className="text-xs font-bold text-rose-600">{reviewError}</p>}
            </div>
          )}
        </div>
      )}

      {/* ---------- registrar ---------- */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest">{isDamage ? 'Reportar prenda dañada' : mode === 'RETURN' ? 'Registrar devolución' : 'Devoluciones y prendas dañadas'}</h2>
        <p className="text-xs text-slate-400 font-bold mt-1">
          {isDamage
            ? 'Una prenda rota o con defecto, sin clienta. Sale del stock de su lote hasta que la administradora decida.'
            : 'La administradora autoriza por llamada; aquí solo se registra. No se devuelve efectivo: la clienta queda con saldo a favor.'}
        </p>
        {!open && (
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button onClick={() => setMode('RETURN')} className="bg-[#2bb297] hover:bg-[#1a8a72] text-white text-xs font-black px-3 py-3 rounded-xl">Devolución de clienta</button>
            <button onClick={() => setMode('DAMAGE')} className="bg-white border border-[#2bb297]/50 text-[#1a8a72] hover:bg-[#2bb297]/5 text-xs font-black px-3 py-3 rounded-xl">Prenda dañada</button>
          </div>
        )}

        {open && (
          <div className="mt-4 space-y-4">
            {/* clienta */}
            {!isDamage && (<div>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Clienta</p>
              {!isNew && selectedCust ? (
                <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5">
                  <span className="text-sm font-bold text-slate-800"><span className="text-[9px] font-black text-slate-400 mr-1.5">{selectedCust.code}</span>{selectedCust.name}</span>
                  <button className="text-xs font-black text-slate-400" onClick={() => { setCustId(''); setCustSearch(''); }}>Cambiar</button>
                </div>
              ) : !isNew ? (
                <>
                  <input type="text" placeholder="Buscar por nombre, código o teléfono" className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm font-bold" value={custSearch} onChange={(e) => setCustSearch(e.target.value)} />
                  {custMatches.length > 0 && (
                    <div className="mt-1 border border-slate-200 rounded-lg overflow-hidden">
                      {custMatches.map((c) => (
                        <button key={c.id} type="button" onClick={() => { setCustId(c.id); setCustSearch(''); }} className="w-full text-left px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 border-b border-slate-100 last:border-0">
                          <span className="text-[9px] font-black text-slate-400 mr-1.5">{c.code}</span>{c.name} <span className="text-xs text-slate-400 font-medium">{c.phone}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <button type="button" onClick={() => setIsNew(true)} className="mt-2 text-xs font-black text-[#1a8a72]">+ Es una clienta nueva</button>
                </>
              ) : (
                <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <input type="text" placeholder="Nombre de la clienta" className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm font-bold bg-white" value={newName} onChange={(e) => setNewName(e.target.value)} />
                  <input type="tel" inputMode="numeric" maxLength={8} placeholder="Teléfono (8 números)" className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm font-bold bg-white" value={newPhone} onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, ''))} />
                  <button type="button" onClick={() => setIsNew(false)} className="text-xs font-black text-slate-400">Mejor buscar una clienta existente</button>
                </div>
              )}
            </div>)}

            {/* prendas */}
            <div>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{isDamage ? 'Prenda dañada' : 'Prenda devuelta'}</p>
              <input type="text" placeholder="Buscar prenda por código o nombre" className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm font-bold" value={garmentSearch} onChange={(e) => setGarmentSearch(e.target.value)} />
              {garmentMatches.length > 0 && (
                <div className="mt-1 border border-slate-200 rounded-lg overflow-hidden">
                  {garmentMatches.map((g) => (
                    <button key={g.id} type="button" onClick={() => addGarment(g)} className="w-full text-left px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 border-b border-slate-100 last:border-0">
                      <span className="text-[9px] font-black text-slate-400 mr-1.5">{g.code}</span>{g.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="space-y-3 mt-3">
                {lines.map((l) => {
                  const options = lotsFor(l.code).map((lot) => ({
                    id: lot.id, label: lot.label, color: lot.color,
                    priceText: `Precio hoy ${formatCurrency(priceFor(l.code, lot.id))}`,
                    available: lot.quantityRemaining,
                  }));
                  const emptyMsg = isDamage ? 'Esta prenda no tiene unidades en el estante, así que no se puede reportar como dañada.' : 'Esta prenda no tiene lotes registrados.';
                  return (
                    <div key={l.key} className="border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-sm font-black text-slate-800"><span className="text-[9px] font-black text-slate-400 mr-1.5">{l.code}</span>{l.name}</p>
                        <button type="button" onClick={() => setLines((cur) => cur.filter((x) => x.key !== l.key))} className="text-xs font-black text-rose-500">Quitar</button>
                      </div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{isDamage ? '¿De qué lote es?' : '¿De qué lote era?'}</p>
                      {options.length === 0 ? (
                        <p className="text-xs text-rose-600 font-bold">{emptyMsg}</p>
                      ) : (
                        <LotPicker options={options} value={l.lotId} onChange={(id) => updateLine(l.key, { lotId: id, credit: String(priceFor(l.code, id)) })} availableLabel="en estante" />
                      )}
                      <div className={`grid ${isDamage ? 'grid-cols-1' : 'grid-cols-2'} gap-3 mt-3 items-end`}>
                        <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Cantidad</p>
                          <QtyStepper value={l.quantity} onChange={(q) => updateLine(l.key, { quantity: q })} max={isDamage ? Math.max(1, lots.find((x) => x.id === l.lotId)?.quantityRemaining || 1) : undefined} size="sm" />
                        </div>
                        {!isDamage && (<div>
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Pagó c/u (Q)</p>
                          <input type="number" inputMode="decimal" min="0" step="0.01" className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm font-bold bg-white" value={l.credit} onChange={(e) => updateLine(l.key, { credit: e.target.value })} />
                        </div>)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{isDamage ? '¿Qué tiene dañada?' : 'Motivo de la devolución'}</p>
              <input type="text" placeholder={isDamage ? 'Ej. rota de la costura, mancha en el frente' : 'Ej. talla equivocada'} className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm font-bold" value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>

            {!isDamage && (
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">¿Quién autorizó?</p>
                <input type="text" placeholder="Ej. Marvi, por llamada" className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm font-bold" value={authorizedBy} onChange={(e) => setAuthorizedBy(e.target.value)} />
              </div>
            )}

            {!isDamage && (
              <div className="flex items-center justify-between bg-[#2bb297]/10 rounded-xl px-4 py-3">
                <span className="text-xs font-black text-[#1a8a72] uppercase tracking-widest">Saldo a favor</span>
                <span className="text-lg font-black text-[#1a8a72]">{formatCurrency(total)}</span>
              </div>
            )}

            {error && <p className="text-xs font-bold text-rose-600">{error}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => { reset(); setOpen(false); }} className="px-4 py-3 rounded-xl text-sm font-black border border-slate-200 text-slate-500">Cancelar</button>
              <button type="button" disabled={saving} onClick={submit} className="flex-1 bg-[#2bb297] hover:bg-[#1a8a72] disabled:opacity-60 text-white text-sm font-black px-4 py-3 rounded-xl">{saving ? 'Guardando…' : isDamage ? 'Reportar prenda dañada' : 'Registrar devolución'}</button>
            </div>
          </div>
        )}
      </div>

      {/* ---------- historial ---------- */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-3">Devoluciones registradas</h2>
        {returns.length === 0 ? (
          <p className="text-sm text-slate-400 font-bold text-center py-4">Todavía no hay devoluciones.</p>
        ) : (
          <div className="space-y-3">
            {returns.slice(0, 30).map((r) => (
              <div key={r.id} className="border border-slate-100 rounded-xl p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-800">#{r.correlative} · {r.kind === 'DAMAGE' ? 'Prenda dañada' : r.customerName}</p>
                    <p className="text-[11px] text-slate-400 font-bold">{formatDate(r.date)} · {r.createdByEmail}</p>
                  </div>
                  {r.kind !== 'DAMAGE' && <span className="text-sm font-black text-[#1a8a72] whitespace-nowrap">{formatCurrency(r.totalCredit)}</span>}
                </div>
                <ul className="mt-2 space-y-1">
                  {r.items.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-2 text-xs text-slate-700">
                      <span className="min-w-0 flex flex-wrap items-center gap-1.5"><span className="font-black">{i.quantity}×</span> {i.name} <LotChip label={i.lotLabel} color={i.lotColor} /></span>
                      <span className="flex items-center gap-1.5 flex-shrink-0">
                        {statusBadge(i)}
                      </span>
                    </li>
                  ))}
                </ul>
                {r.items.some((i) => i.resolutionNote || i.reenteredLotLabel) && (
                  <p className="text-[10px] text-slate-400 font-bold mt-1.5">
                    {r.items.filter((i) => i.status !== 'PENDING_REVIEW').map((i) => `${i.name}: ${i.status === 'DISCARDED' ? 'desechada' : `a ${i.reenteredLotLabel}`}${i.resolutionNote ? ` (${i.resolutionNote})` : ''}`).join(' · ')}
                  </p>
                )}
                <p className="text-[10px] text-slate-400 mt-1">{r.kind === 'DAMAGE' ? 'Daño' : 'Motivo'}: {r.reason}{r.authorizedBy ? ` · autorizó ${r.authorizedBy}` : ''}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
