import React, { useState } from 'react';
import { CashDelivery, CashPurchase, DailyClosing, Reservation, Sale, UserRole, WebPackage } from '../types';
import { formatCurrency, getDisplayName, getLocalDateStr, getDeliveryDays, getDefaultDeliveryStart, getPackageEnvelope, getPettyCashSnapshot, splitCash, shortDay, amountsMatch } from '../utils';
import { DeliveryList } from './DeliveryList';

interface Props {
  sales: Sale[];
  reservations: Reservation[];
  purchases: CashPurchase[];
  closings: DailyClosing[];
  packages: WebPackage[];
  deliveries: CashDelivery[];
  aliases: Record<string, string>;
  role: UserRole | null;
  onRegister: (input: Pick<CashDelivery, 'from' | 'to' | 'days' | 'salesAmount' | 'packagesAmount' | 'note'>) => Promise<void>;
  onVoid: (id: string) => Promise<void>;
  variant?: 'button' | 'card';
}

// "Cerrar semana": registra el dinero que se envía a la administradora y de qué días viene.
export const WeekCloseButton: React.FC<Props> = ({ sales, reservations, purchases, closings, packages, deliveries, aliases, role, onRegister, onVoid, variant = 'button' }) => {
  const [open, setOpen] = useState(false);
  const today = getLocalDateStr();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const days = getDeliveryDays(sales, reservations, purchases, deliveries, from, to);
  const total = Math.round(days.reduce((a, d) => a + d.pending, 0) * 100) / 100;
  const envelope = getPackageEnvelope(packages, deliveries, closings);
  const snapshot = getPettyCashSnapshot(closings, sales, reservations, purchases, today, deliveries);
  const available = snapshot ? splitCash(snapshot.balance).sales : null;
  const toSend = amount.trim() === '' ? Math.max(0, total) : parseFloat(amount);
  const valid = !isNaN(toSend) && toSend >= 0 && (toSend > 0 || envelope > 0);

  const openModal = () => {
    setFrom(getDefaultDeliveryStart(deliveries, closings, today));
    setTo(today);
    setAmount(''); setNote(''); setError(''); setDone('');
    setOpen(true);
  };

  const register = async () => {
    if (!valid) { setError('No hay nada que enviar en esas fechas.'); return; }
    setSaving(true); setError('');
    try {
      await onRegister({
        from, to,
        days: days.filter((d) => !amountsMatch(d.pending, 0)).map((d) => ({ date: d.date, cash: d.cash, purchases: d.purchases, net: d.pending })),
        salesAmount: toSend, packagesAmount: envelope, note: note.trim(),
      });
      setDone(`✓ Envío registrado: ${formatCurrency(toSend + envelope)}`);
    } catch (e) {
      console.error(e);
      setError('No se pudo guardar. Revisa tu conexión e intenta de nuevo.');
    } finally { setSaving(false); }
  };

  const dateCls = 'w-full px-2 py-2 border border-slate-200 rounded-lg text-sm font-bold';
  return (
    <>
      {variant === 'card' ? (
        <button onClick={openModal} className="relative bg-white px-2 py-3 rounded-2xl border border-slate-200 hover:shadow-md hover:border-[#c9a876] transition flex flex-col items-center justify-center text-center gap-1 min-h-[92px]">
          <div className="bg-[#c9a876]/15 w-10 h-10 rounded-xl flex items-center justify-center"><svg className="w-5 h-5 text-[#8a6a3f]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg></div>
          <p className="font-black text-slate-800 text-[13px] leading-tight mt-1">Cerrar semana</p>
          <p className="text-[11px] text-slate-400 font-bold leading-tight">Enviar efectivo</p>
        </button>
      ) : (
        <button onClick={openModal} className="inline-flex font-black px-6 py-4 rounded-2xl text-sm items-center justify-center gap-2 shadow-sm uppercase tracking-wide border-2 bg-white border-[#c9a876] text-[#8a6a3f]">Cerrar semana</button>
      )}

      {open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[92vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
              <h2 className="text-lg font-black text-slate-800">Cerrar semana</h2>
              <button onClick={() => setOpen(false)} className="text-slate-400 text-xl leading-none">×</button>
            </div>
            <div className="p-4 space-y-4">
              {done ? (
                <p className="bg-[#2bb297]/10 border border-[#2bb297]/30 rounded-xl p-4 text-center text-sm font-black text-[#1a8a72]">{done}</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase">Desde<input type="date" className={dateCls} value={from} max={to} onChange={(e) => { setFrom(e.target.value || to); setAmount(''); }} /></label>
                    <label className="text-[10px] font-black text-slate-400 uppercase">Hasta<input type="date" className={dateCls} value={to} min={from} max={today} onChange={(e) => { setTo(e.target.value || today); setAmount(''); }} /></label>
                  </div>

                  <table className="w-full text-xs">
                    <thead><tr className="text-[9px] font-black text-slate-400 uppercase border-b border-slate-200">
                      <th className="text-left py-1">Día</th><th className="text-right">Efectivo</th><th className="text-right">Compras</th><th className="text-right">A enviar</th>
                    </tr></thead>
                    <tbody>
                      {days.map((d) => (
                        <tr key={d.date} className="border-b border-slate-100">
                          <td className="py-1.5 font-bold text-slate-600">{shortDay(d.date)}{d.sent !== 0 && <span className="block text-[9px] text-[#8a6a3f] font-black">{amountsMatch(d.pending, 0) ? 'ya enviado' : `ya se envió ${formatCurrency(d.sent)}`}</span>}</td>
                          <td className="text-right font-bold text-slate-700">{formatCurrency(d.cash)}</td>
                          <td className={`text-right font-bold ${d.purchases > 0 ? 'text-[#8c3a4b]' : 'text-slate-300'}`}>{formatCurrency(d.purchases)}</td>
                          <td className="text-right font-black text-slate-800">{formatCurrency(d.pending)}</td>
                        </tr>
                      ))}
                      {days.length === 0 && <tr><td colSpan={4} className="py-3 text-center text-slate-400 font-bold">No hay efectivo en esas fechas.</td></tr>}
                    </tbody>
                  </table>

                  <div className="bg-slate-50 rounded-xl p-3 space-y-2">
                    <div className="flex justify-between text-sm"><span className="font-black text-slate-700 uppercase">Total de esos días</span><span className="font-black text-[#1a8a72]">{formatCurrency(total)}</span></div>
                    <label className="flex justify-between items-center gap-2 text-sm"><span className="font-bold text-slate-600">Ventas que envías (Q)</span>
                      <input type="number" min="0" step="any" inputMode="decimal" aria-label="Ventas que envías" className="w-28 px-2 py-1.5 border border-slate-200 rounded-lg text-right font-black" value={amount} placeholder={Math.max(0, total).toFixed(2)} onChange={(e) => setAmount(e.target.value)} />
                    </label>
                    {envelope > 0 && <div className="flex justify-between text-sm"><span className="font-bold text-[#8c3a4b]">+ Sobre de paquetes</span><span className="font-black text-slate-800">{formatCurrency(envelope)}</span></div>}
                    <div className="flex justify-between border-t border-slate-200 pt-2"><span className="font-black text-slate-800 uppercase">Total a enviar</span><span className="font-black text-lg text-slate-900">{formatCurrency((toSend || 0) + envelope)}</span></div>
                    {available !== null && toSend > available + 0.009 && <p className="text-[11px] font-black text-[#8c3a4b]">Ojo: según el último cierre solo hay {formatCurrency(available)} de ventas. La caja chica no se envía.</p>}
                  </div>

                  <input className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" placeholder="Nota (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
                  {error && <p className="text-xs font-bold text-[#8c3a4b]">{error}</p>}
                  <button onClick={register} disabled={saving || !valid} className="w-full py-3 bg-[#2bb297] disabled:bg-slate-300 text-white text-sm font-black rounded-xl uppercase tracking-wide">{saving ? 'Guardando...' : 'Registrar envío'}</button>
                </>
              )}
              <DeliveryList deliveries={deliveries} aliases={aliases} role={role} onVoid={onVoid} limit={5} />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
