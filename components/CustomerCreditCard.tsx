import React, { useState } from 'react';
import { CreditTransaction, Customer, ReturnRecord } from '../types';
import { formatCurrency, formatDate, getLotColorStyle } from '../utils';

interface Props {
  customers: Customer[];
  creditLedger: CreditTransaction[];
  returns: ReturnRecord[];
}

const TYPE_LABELS: Record<string, string> = {
  EARNED_EXPIRED_RESERVATION: 'Apartado vencido liberado',
  EARNED_RETURN: 'Devolución aceptada',
  USED_IN_SALE: 'Usado en una venta',
  REFUND_CANCELLED_SALE: 'Venta anulada (se devolvió)',
  MANUAL_ADJUSTMENT: 'Ajuste manual',
  WRITTEN_OFF: 'Dado de baja',
};

// Ficha "Saldos a favor": lo que la tienda les debe a las clientas en mercadería
// (devoluciones aceptadas y apartados vencidos). Es lo contrario de "Saldos pendientes".
export const CustomerCreditCard: React.FC<Props> = ({ customers, creditLedger, returns }) => {
  const [openId, setOpenId] = useState<string | null>(null);
  const withCredit = customers
    .filter((c) => (c.creditBalance || 0) > 0.009)
    .sort((a, b) => (b.creditBalance || 0) - (a.creditBalance || 0));

  if (withCredit.length === 0) return null;
  const total = withCredit.reduce((a, c) => a + (c.creditBalance || 0), 0);

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 h-fit">
      <div className="flex items-start justify-between gap-3 mb-1">
        <h2 className="text-lg font-black text-slate-800 uppercase tracking-tight">Saldos a favor</h2>
        <span className="text-sm font-black text-[#8a6a3f] whitespace-nowrap">{formatCurrency(total)}</span>
      </div>
      <p className="text-[10px] text-slate-400 font-bold uppercase mb-4">Lo que la tienda les debe en mercadería: devoluciones y apartados vencidos (no se devuelve efectivo)</p>

      <div className="space-y-2">
        {withCredit.map((c) => {
          const isOpen = openId === c.id;
          const movements = creditLedger.filter((t) => t.customerId === c.id).slice(0, 12);
          return (
            <div key={c.id} className="bg-slate-50 border border-slate-100 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : c.id)}
                className="w-full flex items-center justify-between gap-2 p-3 text-left hover:bg-slate-100/60 transition"
                aria-expanded={isOpen}
              >
                <div className="flex flex-col min-w-0">
                  <span className="text-[8px] font-black bg-[#c9a876]/20 text-[#8a6a3f] px-1 rounded w-fit mb-1">{c.code}</span>
                  <p className="text-sm font-black text-slate-800 truncate">{c.name}</p>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">{isOpen ? 'ocultar' : 'ver detalle'}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className="text-right">
                    <p className="text-sm font-black text-[#8a6a3f]">{formatCurrency(c.creditBalance || 0)}</p>
                    <p className="text-[10px] text-slate-400 font-bold uppercase">A su favor</p>
                  </div>
                  <svg className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </button>
              {isOpen && (
                <div className="border-t border-slate-200 bg-white px-3 py-2 space-y-3">
                  {movements.length === 0 && <p className="text-xs text-slate-400 font-bold py-1">Sin movimientos registrados.</p>}
                  {movements.map((t) => {
                    const ret = t.returnId ? returns.find((r) => r.id === t.returnId) : undefined;
                    return (
                      <div key={t.id} className="text-xs">
                        <div className="flex justify-between font-black text-slate-500 uppercase text-[10px] tracking-wide">
                          <span>{TYPE_LABELS[t.type] || t.type} · {formatDate(t.date)}</span>
                          <span className={t.amount >= 0 ? 'text-[#1a8a72]' : 'text-[#8c3a4b]'}>{t.amount >= 0 ? '+' : '−'}{formatCurrency(Math.abs(t.amount))}</span>
                        </div>
                        {ret ? (
                          <ul className="mt-1 space-y-0.5">
                            {ret.items.map((it) => {
                              const b = getLotColorStyle(it.lotColor);
                              return (
                                <li key={it.id} className="flex justify-between gap-2 text-slate-700">
                                  <span className="min-w-0">
                                    <span className="font-black">{it.quantity}×</span> {it.name}
                                    <span className="ml-1.5 px-2 py-0.5 rounded-full text-[9px] font-black uppercase" style={{ backgroundColor: b.bg, color: b.text }}>{it.lotLabel}</span>
                                  </span>
                                  <span className="whitespace-nowrap text-slate-500">{formatCurrency(it.creditPerUnit * it.quantity)}</span>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          t.note && <p className="mt-0.5 text-slate-500">{t.note}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
