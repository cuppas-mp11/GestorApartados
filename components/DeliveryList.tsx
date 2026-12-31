import React, { useState } from 'react';
import { CashDelivery, UserRole } from '../types';
import { formatCurrency, getDisplayName, shortDay } from '../utils';
import { buildDeliveryPdf, downloadPdf } from '../reportPdf';
import { confirmDialog } from './ConfirmDialog';

// Detalle de un cierre de semana: días incluidos, total enviado y PDF.
export const DeliveryDetail: React.FC<{ delivery: CashDelivery; aliases: Record<string, string>; role: UserRole | null; onVoid?: (id: string) => Promise<void> }> = ({ delivery: d, aliases, role, onVoid }) => (
  <div className="mt-2 text-[11px] font-bold text-slate-500 space-y-0.5">
    {d.days.map((x) => <div key={x.date} className="flex justify-between"><span>{shortDay(x.date)}</span><span>{formatCurrency(x.net)}</span></div>)}
    <div className="flex justify-between border-t border-slate-100 pt-1"><span>Ventas enviadas</span><span>{formatCurrency(d.salesAmount)}</span></div>
    {d.packagesAmount > 0 && <div className="flex justify-between"><span>Sobre de paquetes</span><span>{formatCurrency(d.packagesAmount)}</span></div>}
    <p className="text-slate-400">{getDisplayName(d.createdByEmail, aliases)} · {new Date(d.createdAt).toLocaleDateString('es-GT')}{d.note ? ` · ${d.note}` : ''}</p>
    <div className="flex gap-3 pt-1">
      <button type="button" className="underline text-slate-600" onClick={async () => downloadPdf(await buildDeliveryPdf(d, aliases), `Cierre_semana_${d.from}_a_${d.to}.pdf`)}>PDF</button>
      {role === 'admin' && onVoid && d.status === 'ACTIVE' && (
        <button type="button" className="underline text-[#8c3a4b]" onClick={async () => { if (await confirmDialog('¿Anular este cierre de semana? El dinero vuelve a contar como pendiente.', { danger: true, confirmLabel: 'Anular' })) await onVoid(d.id); }}>Anular</button>
      )}
    </div>
  </div>
);

export const DeliveryList: React.FC<{ deliveries: CashDelivery[]; aliases: Record<string, string>; role: UserRole | null; onVoid?: (id: string) => Promise<void>; limit?: number }> = ({ deliveries, aliases, role, onVoid, limit = 5 }) => {
  const [openId, setOpenId] = useState('');
  const list = [...deliveries].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  if (list.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Cierres de semana</p>
      {list.map((d) => (
        <div key={d.id} className={`border border-slate-200 rounded-xl px-3 py-2 ${d.status === 'VOIDED' ? 'opacity-50' : ''}`}>
          <button type="button" onClick={() => setOpenId(openId === d.id ? '' : d.id)} className="w-full flex justify-between text-sm">
            <span className="font-bold text-slate-600">{shortDay(d.from)} → {shortDay(d.to)}{d.status === 'VOIDED' && ' · ANULADO'}</span>
            <span className="font-black text-[#1a8a72]">{formatCurrency(d.salesAmount + d.packagesAmount)}</span>
          </button>
          {openId === d.id && <DeliveryDetail delivery={d} aliases={aliases} role={role} onVoid={onVoid} />}
        </div>
      ))}
    </div>
  );
};
