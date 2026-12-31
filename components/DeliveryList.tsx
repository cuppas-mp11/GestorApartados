import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { EyeIcon } from './ClosingView';
import { CashDelivery, UserRole } from '../types';
import { formatCurrency, getDisplayName, shortDay } from '../utils';
import { buildDeliveryPdf, downloadPdf } from '../reportPdf';
import { confirmDialog } from './ConfirmDialog';

// Vista en pantalla de un cierre de semana (lo mismo que trae el PDF). Va en un
// portal para quedar encima de la ventana "Cerrar semana".
const DeliveryView: React.FC<{ delivery: CashDelivery; aliases: Record<string, string>; onClose: () => void }> = ({ delivery: d, aliases, onClose }) => createPortal(
  <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60] backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[92vh] overflow-hidden flex flex-col">
      <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50 flex-shrink-0">
        <div>
          <h2 className="text-lg font-black text-slate-800">Cierre de semana{d.status === 'VOIDED' && ' · Anulado'}</h2>
          <p className="text-xs font-black text-[#8a6a3f] mt-0.5">{shortDay(d.from)} → {shortDay(d.to)}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="text-slate-400 hover:text-slate-600 text-xl leading-none">×</button>
      </div>
      <div className="p-5 space-y-4 overflow-y-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-[9px] font-black text-slate-400 uppercase">
              <th className="text-left py-1">Día</th><th className="text-right py-1">Efectivo</th><th className="text-right py-1">Compras</th><th className="text-right py-1">Enviado</th>
            </tr>
          </thead>
          <tbody>
            {d.days.map((x) => (
              <tr key={x.date} className="border-t border-slate-100 font-bold text-slate-600">
                <td className="py-1.5">{shortDay(x.date)}</td>
                <td className="text-right">{formatCurrency(x.cash)}</td>
                <td className="text-right">{formatCurrency(x.purchases)}</td>
                <td className="text-right font-black text-slate-800">{formatCurrency(x.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="bg-slate-50 rounded-xl p-4 space-y-1.5 text-sm">
          <div className="flex justify-between"><span className="font-bold text-slate-600">Ventas enviadas</span><span className="font-black text-slate-700">{formatCurrency(d.salesAmount)}</span></div>
          {d.packagesAmount > 0 && <div className="flex justify-between"><span className="font-bold text-slate-600">Sobre de paquetes</span><span className="font-black text-slate-700">{formatCurrency(d.packagesAmount)}</span></div>}
          <div className="flex justify-between border-t border-slate-200 pt-1.5"><span className="font-black text-slate-700 uppercase">Total enviado</span><span className="font-black text-[#1a8a72]">{formatCurrency(d.salesAmount + d.packagesAmount)}</span></div>
        </div>
        <p className="text-[11px] font-bold text-slate-400">{getDisplayName(d.createdByEmail, aliases)} · {new Date(d.createdAt).toLocaleString('es-GT')}</p>
        {d.note && <p className="text-[11px] font-bold text-slate-600">Nota: {d.note}</p>}
      </div>
      <div className="p-4 border-t border-slate-100 bg-slate-50 flex-shrink-0">
        <button type="button" onClick={onClose} className="w-full py-2.5 bg-slate-200 text-slate-600 text-xs font-black rounded-xl uppercase tracking-wide">Cerrar</button>
      </div>
    </div>
  </div>,
  document.body,
);

// Detalle de un cierre de semana: días incluidos, total enviado y PDF.
export const DeliveryDetail: React.FC<{ delivery: CashDelivery; aliases: Record<string, string>; role: UserRole | null; onVoid?: (id: string) => Promise<void> }> = ({ delivery: d, aliases, role, onVoid }) => {
  const [viewing, setViewing] = useState(false);
  return (
  <div className="mt-2 text-[11px] font-bold text-slate-500 space-y-0.5">
    {d.days.map((x) => <div key={x.date} className="flex justify-between"><span>{shortDay(x.date)}</span><span>{formatCurrency(x.net)}</span></div>)}
    <div className="flex justify-between border-t border-slate-100 pt-1"><span>Ventas enviadas</span><span>{formatCurrency(d.salesAmount)}</span></div>
    {d.packagesAmount > 0 && <div className="flex justify-between"><span>Sobre de paquetes</span><span>{formatCurrency(d.packagesAmount)}</span></div>}
    <p className="text-slate-400">{getDisplayName(d.createdByEmail, aliases)} · {new Date(d.createdAt).toLocaleDateString('es-GT')}{d.note ? ` · ${d.note}` : ''}</p>
    <div className="flex gap-2 pt-1">
      <button type="button" onClick={() => setViewing(true)} title="Ver cierre en pantalla" aria-label="Ver cierre" className="text-slate-600 border border-slate-300 bg-white hover:bg-slate-100 px-2 py-1 rounded-lg"><EyeIcon /></button>
      <button type="button" className="text-[10px] font-black text-slate-600 border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 rounded-lg uppercase" onClick={async () => downloadPdf(await buildDeliveryPdf(d, aliases), `Cierre_semana_${d.from}_a_${d.to}.pdf`)}>PDF</button>
      {role === 'admin' && onVoid && d.status === 'ACTIVE' && (
        <button type="button" className="ml-auto text-[10px] font-black text-[#8c3a4b] border border-[#8c3a4b]/40 bg-white px-2.5 py-1 rounded-lg uppercase" onClick={async () => { if (await confirmDialog('¿Anular este cierre de semana? El dinero vuelve a contar como pendiente.', { danger: true, confirmLabel: 'Anular' })) await onVoid(d.id); }}>Anular</button>
      )}
    </div>
    {viewing && <DeliveryView delivery={d} aliases={aliases} onClose={() => setViewing(false)} />}
  </div>
  );
};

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
