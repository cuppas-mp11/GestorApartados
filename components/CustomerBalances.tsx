import React, { useState } from 'react';
import { Reservation, ReservationStatus } from '../types';
import { formatCurrency, formatDate, getLotColorStyle, getBalance, getTotalPaid, getTotalPrice } from '../utils';

interface CustomerBalancesProps {
  reservations: Reservation[];
}

export const CustomerBalances: React.FC<CustomerBalancesProps> = ({ reservations }) => {
  const [openName, setOpenName] = useState<string | null>(null);
  const pendingReservations = reservations.filter(r => r.status === ReservationStatus.PENDING);

  const customerBalances = pendingReservations.reduce((acc, curr) => {
    const balance = getBalance(curr);

    if (!acc[curr.customerName]) {
      acc[curr.customerName] = {
        name: curr.customerName,
        code: curr.customerCode,
        totalBalance: 0,
        count: 0,
        list: [] as Reservation[]
      };
    }

    acc[curr.customerName].totalBalance += balance;
    acc[curr.customerName].count += 1;
    acc[curr.customerName].list.push(curr);

    return acc;
  }, {} as Record<string, { name: string; code: string; totalBalance: number; count: number; list: Reservation[] }>);

  const sortedCustomers = Object.values(customerBalances).sort((a, b) => b.totalBalance - a.totalBalance);

  if (sortedCustomers.length === 0) return null;

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 h-fit">
      <h2 className="text-lg font-black text-slate-800 uppercase tracking-tight mb-1">Saldos Pendientes</h2>
      <p className="text-[10px] text-slate-400 font-bold uppercase mb-4">Lo que deben por apartados activos (no confundir con "saldo a favor")</p>
      <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
        {sortedCustomers.map((customer) => {
          const isOpen = openName === customer.name;
          return (
            <div key={customer.name} className="bg-slate-50 border border-slate-100 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenName(isOpen ? null : customer.name)}
                className="w-full flex items-center justify-between gap-2 p-3 text-left hover:bg-slate-100/60 transition"
                aria-expanded={isOpen}
              >
                <div className="flex flex-col min-w-0">
                  <span className="text-[8px] font-black bg-[#2bb297]/10 text-[#2bb297] px-1 rounded w-fit mb-1">{customer.code}</span>
                  <p className="text-sm font-black text-slate-800 truncate">{customer.name}</p>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">{customer.count} apartado(s) · {isOpen ? 'ocultar' : 'ver detalle'}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className="text-right">
                    <p className="text-sm font-black text-[#1a8a72]">{formatCurrency(customer.totalBalance)}</p>
                    <p className="text-[10px] text-slate-400 font-bold uppercase">Saldo Total</p>
                  </div>
                  <svg className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </button>
              {isOpen && (
                <div className="border-t border-slate-200 bg-white px-3 py-2 space-y-3">
                  {customer.list.map((r) => (
                    <div key={r.id} className="text-xs">
                      <div className="flex justify-between font-black text-slate-500 uppercase text-[10px] tracking-wide">
                        <span>Apartado #{r.correlative} · {formatDate(r.date)}</span>
                        <span className="text-[#1a8a72]">Debe {formatCurrency(getBalance(r))}</span>
                      </div>
                      <ul className="mt-1 space-y-0.5">
                        {r.items.map((it) => (
                          <li key={it.id} className="flex justify-between gap-2 text-slate-700">
                            <span className="min-w-0">
                              <span className="font-black">{it.quantity}×</span> {it.name}
                              {it.lotLabel && (() => { const b = getLotColorStyle(it.lotColor); return <span className="ml-1.5 px-2 py-0.5 rounded-full text-[9px] font-black uppercase" style={{ backgroundColor: b.bg, color: b.text }}>{it.lotLabel}</span>; })()}
                            </span>
                            <span className="whitespace-nowrap text-slate-500">{formatCurrency(it.pricePerUnit * it.quantity)}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1 text-[10px] text-slate-400 font-bold">
                        Total {formatCurrency(getTotalPrice(r))} · Abonado {formatCurrency(getTotalPaid(r))}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
