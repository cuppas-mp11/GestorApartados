import React from 'react';
import { Reservation, ReservationStatus } from '../types';
import { isOverdue, formatCurrency, getBalance } from '../utils';

interface StatsProps {
  reservations: Reservation[];
}

// Resumen de apartados en una sola línea compacta.
export const Stats: React.FC<StatsProps> = ({ reservations }) => {
  const pendingReservations = reservations.filter(r => r.status === ReservationStatus.PENDING);
  const activeCount = pendingReservations.length;
  const overdueCount = pendingReservations.filter(r => isOverdue(r.date)).length;
  const totalBalancePending = pendingReservations.reduce((acc, curr) => acc + getBalance(curr), 0);

  return (
    <div className="bg-white rounded-xl border border-slate-200 px-3 py-2.5 mb-6 flex items-center divide-x divide-slate-200">
      <div className="flex-1 text-center px-1">
        <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider leading-none">Activos</p>
        <p className="text-base font-black text-[#2bb297] leading-tight mt-1">{activeCount}</p>
      </div>
      <div className="flex-[1.6] text-center px-1">
        <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider leading-none">Por cobrar</p>
        <p className="text-base font-black text-[#1a8a72] leading-tight mt-1">{formatCurrency(totalBalancePending)}</p>
      </div>
      <div className="flex-1 text-center px-1">
        <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider leading-none">Vencidos</p>
        <p className="text-base font-black text-[#8c3a4b] leading-tight mt-1">{overdueCount}</p>
      </div>
    </div>
  );
};
