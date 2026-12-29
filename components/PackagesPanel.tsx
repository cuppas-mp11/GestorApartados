import React, { useState } from 'react';
import { Customer, SalePayment, UserRole, WebPackage } from '../types';
import { formatCurrency, formatDate, calculateDaysPassed, getDisplayName, paymentMethodLabel } from '../utils';
import { confirmDialog } from './ConfirmDialog';
import { PackagePayment } from './PackagePayment';

interface Props {
  packages: WebPackage[];
  role: UserRole | null;
  customers: Customer[];
  aliases: Record<string, string>;
  onSend: (id: string) => Promise<void>;
  onReceive: (id: string) => Promise<void>;
  onDeliver: (id: string, payments: SalePayment[]) => Promise<void>;
  incomingOnly?: boolean; // en Inventario: solo los que vienen en camino
}

const fail = (e: unknown) => { console.error(e); alert('No se pudo guardar. Revisa tu conexión e intenta de nuevo.'); };

// Paquetes de ventas web que la clienta recoge en la tienda. No tocan inventario, colores ni ventas de tienda.
export const PackagesPanel: React.FC<Props> = ({ packages, role, customers, aliases, onSend, onReceive, onDeliver, incomingOnly }) => {
  const [delivering, setDelivering] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isAdmin = role === 'admin';
  const active = packages.filter((p) => p.status !== 'CANCELLED');
  const by = (s: WebPackage['status']) => active.filter((p) => p.status === s).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const delivered = by('DELIVERED').sort((a, b) => (b.deliveredAt || '').localeCompare(a.deliveredAt || '')).slice(0, 20);

  const run = async (fn: () => Promise<void>) => {
    setSaving(true);
    try { await fn(); setDelivering(null); } catch (e) { fail(e); } finally { setSaving(false); }
  };

  const card = (p: WebPackage) => (
    <div key={p.id} className="bg-white border-2 border-[#8c3a4b]/25 rounded-2xl p-4">
      <div className="flex justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-black text-[#8c3a4b] uppercase tracking-widest">Paquete web #{p.webCorrelative}</p>
          <p className="text-sm font-black text-slate-800 break-words">{p.customerName}</p>
          <p className="text-[11px] font-bold text-slate-400">
            {p.pieces} prenda(s){p.phone ? ` · ${p.phone}` : ''}
            {p.receivedAt ? ` · ingresó el ${formatDate(p.receivedAt)}` : p.sentAt ? ` · enviado el ${formatDate(p.sentAt)}` : ` · vendido el ${formatDate(p.createdAt)}`}
          </p>
          {p.status === 'RECEIVED' && p.receivedAt && calculateDaysPassed(p.receivedAt) > 0 && <p className="text-[10px] font-black text-[#8a6a3f]">Esperando hace {calculateDaysPassed(p.receivedAt)} día(s)</p>}
          {p.note && <p className="text-[11px] italic text-slate-400">{p.note}</p>}
        </div>
        <span className={`shrink-0 h-fit text-[11px] font-black px-2 py-1 rounded-full ${p.payOnPickup ? 'bg-[#c9a876]/20 text-[#8a6a3f]' : 'bg-[#2bb297]/15 text-[#1a8a72]'}`}>
          {p.payOnPickup ? `${p.status === 'DELIVERED' ? 'Cobrado' : 'Cobrar'} ${formatCurrency(p.amountDue)}` : 'Ya pagado'}
        </span>
      </div>

      {p.status === 'PENDING_SEND' && isAdmin && (
        <button disabled={saving} onClick={() => run(() => onSend(p.id))} className="mt-3 w-full py-2.5 bg-[#8c3a4b] text-white text-xs font-black rounded-xl uppercase">Marcar como enviado</button>
      )}
      {p.status === 'SENT' && (
        <button disabled={saving} onClick={async () => { if (await confirmDialog(`¿Recibiste el paquete de ${p.customerName}?`, { confirmLabel: 'Sí, recibido' })) await run(() => onReceive(p.id)); }} className="mt-3 w-full py-2.5 bg-[#2bb297] text-white text-xs font-black rounded-xl uppercase">✓ Recibido</button>
      )}
      {p.status === 'RECEIVED' && (delivering === p.id ? (
        <div className="mt-3 border-t border-slate-100 pt-3 space-y-2">
          {p.payOnPickup ? (
            <PackagePayment total={p.amountDue} customers={customers} saving={saving} onConfirm={(pays) => run(() => onDeliver(p.id, pays))} />
          ) : (
            <button disabled={saving} onClick={() => run(() => onDeliver(p.id, []))} className="w-full py-3 bg-[#2bb297] text-white text-sm font-black rounded-xl uppercase">Confirmar entrega (no se cobra)</button>
          )}
          <button onClick={() => setDelivering(null)} className="w-full py-2 text-xs font-black text-slate-400 underline">Cancelar</button>
        </div>
      ) : (
        <button onClick={() => setDelivering(p.id)} className="mt-3 w-full py-2.5 bg-slate-800 text-white text-xs font-black rounded-xl uppercase">Entregar a la clienta</button>
      ))}
      {p.status === 'DELIVERED' && p.deliveredAt && (
        <p className="mt-2 text-[10px] font-bold text-slate-400">
          Entregado el {formatDate(p.deliveredAt)} por {getDisplayName(p.deliveredByEmail || '', aliases)}
          {(p.payments || []).length > 0 && ` · ${p.payments!.map((x) => `${paymentMethodLabel(x.method)} ${formatCurrency(x.amount)}`).join(' + ')}`}
        </p>
      )}
    </div>
  );

  if (incomingOnly) {
    const incoming = by('SENT');
    return incoming.length === 0 ? null : <div className="space-y-2 mb-4">{incoming.map(card)}</div>;
  }

  const section = (title: string, list: WebPackage[]) => list.length > 0 && (
    <div className="space-y-2">
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{title} ({list.length})</p>
      {list.map(card)}
    </div>
  );

  return (
    <div className="max-w-xl space-y-5">
      <div>
        <h2 className="text-lg font-black text-slate-800">Paquetes</h2>
        <p className="text-[11px] font-bold text-slate-400">Ventas web que la clienta recoge en la tienda.</p>
      </div>
      {isAdmin && section('Por enviar a la tienda', by('PENDING_SEND'))}
      {section('En camino · marca cuando lleguen', by('SENT'))}
      {section('En tienda · por entregar', by('RECEIVED'))}
      {section('Entregados (últimos 20)', delivered)}
      {active.filter((p) => isAdmin || p.status !== 'PENDING_SEND').length === 0 && <p className="text-xs font-bold text-slate-400 py-6 text-center">No hay paquetes.</p>}
    </div>
  );
};
