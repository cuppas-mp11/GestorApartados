import React, { useState } from 'react';
import { CashDelivery, DailyClosing, Sale, UserRole, WebSale } from '../types';
import { formatCurrency, formatDate, getCashStatus, getDeliveredSince, getDisplayName, isSameLocalDay, PAYMENT_METHODS, shortDay } from '../utils';
import { DeliveryDetail } from './DeliveryList';
import { ClosingView, EyeIcon } from './ClosingView';
import { buildDayReportPdf, dayReportFileName, downloadPdf } from '../reportPdf';

interface ClosingsPanelProps {
  deliveries?: CashDelivery[];
  onVoidDelivery?: (id: string) => Promise<void>;
  closings: DailyClosing[];
  sales: Sale[];
  webSales?: WebSale[]; // solo la administradora las recibe
  aliases: Record<string, string>;
  role: UserRole | null;
  onMarkSeen: (closing: DailyClosing) => void;
}

// Cierres del día y de semana en una sola lista, una línea por cierre; al tocarla se
// ve el detalle. La vendedora solo consulta: "NUEVO", "Marcar visto" y "Anular" son
// de la administradora.
export const ClosingsPanel: React.FC<ClosingsPanelProps> = ({ closings, sales, webSales = [], aliases, role, deliveries = [], onVoidDelivery, onMarkSeen }) => {
  const [expanded, setExpanded] = useState(false);
  const [openId, setOpenId] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<DailyClosing | null>(null);
  if (!role || (closings.length === 0 && deliveries.length === 0)) return null;

  const sorted = [...closings].sort((a, b) => b.date.localeCompare(a.date));
  const isAdmin = role === 'admin';
  const isNew = (c: DailyClosing) => isAdmin && !c.seenAt;
  const unseen = sorted.filter(isNew).length;
  const latest = sorted[0];
  const sentAfter = getDeliveredSince(deliveries, latest);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  const sent30 = sorted.filter((c) => c.date >= cutoff.toISOString().slice(0, 10)).reduce((acc, c) => acc + (c.sentToAdmin || 0), 0)
    + deliveries.filter((d) => d.status === 'ACTIVE' && d.createdAt >= cutoff.toISOString()).reduce((acc, d) => acc + d.salesAmount + d.packagesAmount, 0);
  // El cierre de semana queda arriba del cierre del último día que abarca.
  const rows = [
    ...sorted.map((c) => ({ key: `d-${c.id}`, order: `${c.date}-0-${c.closedAt}`, day: c, week: undefined as CashDelivery | undefined })),
    ...deliveries.map((d) => ({ key: `w-${d.id}`, order: `${d.to}-1-${d.createdAt}`, day: undefined as DailyClosing | undefined, week: d })),
  ].sort((a, b) => b.order.localeCompare(a.order));
  const visible = expanded ? rows : rows.filter((r, i) => i < 7 || (r.day && isNew(r.day)));

  const pdf = async (c: DailyClosing) => {
    setBusyId(c.id);
    try {
      const daySales = sales.filter((s) => isSameLocalDay(s.date, c.date)).sort((a, b) => a.correlative - b.correlative);
      downloadPdf(await buildDayReportPdf(daySales, c.date, aliases, c), dayReportFileName(c.date));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 mb-4">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
          Cierres
          {unseen > 0 && <span className="ml-2 bg-[#8c3a4b] text-white px-2 py-0.5 rounded-full normal-case tracking-normal">{unseen} nuevo{unseen === 1 ? '' : 's'}</span>}
        </p>
        {rows.length > 7 && (
          <button onClick={() => setExpanded(!expanded)} className="text-[10px] font-black text-[#2bb297] hover:text-[#1a8a72] uppercase">
            {expanded ? 'Ver menos' : `Ver todos (${rows.length})`}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 mb-3">
        <div className="bg-slate-50 rounded-xl px-3 py-2">
          <p className="text-[9px] font-black text-slate-400 uppercase">Caja chica (último cierre)</p>
          <p className="text-lg font-black text-slate-800">{formatCurrency(latest ? latest.fundKept ?? latest.keptInBox : 0)}</p>
          {latest?.salesKept !== undefined && <p className="text-[9px] text-[#8a6a3f] font-black">Ventas sin enviar: {formatCurrency(Math.max(0, latest.salesKept - sentAfter))}</p>}
          <p className="text-[9px] text-slate-400 font-bold">{latest ? `al ${formatDate(latest.date)}` : 'sin cierres'}</p>
        </div>
        <div className="bg-slate-50 rounded-xl px-3 py-2">
          <p className="text-[9px] font-black text-slate-400 uppercase">Enviado a la admin (30 días)</p>
          <p className="text-lg font-black text-[#1a8a72]">{formatCurrency(sent30)}</p>
        </div>
      </div>

      <div className="space-y-1.5">
        {visible.map((r) => {
          const open = openId === r.key;
          const toggle = () => setOpenId(open ? '' : r.key);
          if (r.week) {
            const d = r.week;
            return (
              <div key={r.key} className={`rounded-xl border border-[#2bb297]/40 bg-[#2bb297]/10 px-3 py-2 ${d.status === 'VOIDED' ? 'opacity-50' : ''}`}>
                <button type="button" onClick={toggle} aria-expanded={open} className="w-full flex items-center justify-between gap-3 text-left">
                  <span>
                    <span className="block text-[9px] font-black text-[#1a8a72] uppercase">Cierre de semana{d.status === 'VOIDED' && ' · anulado'}</span>
                    <span className="block text-sm font-bold text-slate-700">{shortDay(d.from)} → {shortDay(d.to)}</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-sm font-black text-[#1a8a72]">{formatCurrency(d.salesAmount + d.packagesAmount)}</span>
                    <span className="block text-[9px] font-bold text-slate-400">enviado</span>
                  </span>
                </button>
                {open && <DeliveryDetail delivery={d} aliases={aliases} role={role} onVoid={onVoidDelivery} />}
              </div>
            );
          }
          const c = r.day!;
          const cash = getCashStatus(c);
          return (
            <div key={r.key} className={`rounded-xl border px-3 py-2 ${isNew(c) ? 'border-[#c9a876]/50 bg-[#c9a876]/10' : 'border-slate-200'}`}>
              <button type="button" onClick={toggle} aria-expanded={open} className="w-full flex items-center justify-between gap-3 text-left">
                <span>
                  <span className="block text-[9px] font-black text-slate-400 uppercase">
                    Cierre del día
                    {isNew(c) && <span className="ml-2 text-white bg-[#8c3a4b] px-1.5 py-0.5 rounded-full">NUEVO</span>}
                    {!cash.ok && <span className="ml-2 text-[#8c3a4b] whitespace-nowrap">{cash.label}</span>}
                  </span>
                  <span className="block text-sm font-bold text-slate-700">{shortDay(c.date)}</span>
                </span>
                <span className="text-right">
                  <span className="block text-sm font-black text-slate-700">{formatCurrency(c.totalSold)}</span>
                  <span className="block text-[9px] font-bold text-slate-400">vendido</span>
                </span>
              </button>
              {open && (
                <div className="mt-2 pt-2 border-t border-slate-100">
                  <p className="text-[10px] text-slate-400 font-bold">
                    {getDisplayName(c.closedByEmail, aliases)} · {new Date(c.closedAt).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}
                    {c.seenAt && ` · visto por ${getDisplayName(c.seenByEmail, aliases)}`}
                  </p>
                  <p className="text-[10px] text-slate-400 font-bold">Ventas: {c.salesCount} · Prendas: {c.itemsCount}</p>
              <div className="mt-2 flex items-center justify-between gap-3 flex-wrap">
                <div className="text-[11px] font-bold text-slate-500">
                  Efectivo: sistema {formatCurrency(c.expectedCash)} · contado {formatCurrency(c.countedCash)}{' '}
                  <span className={`font-black px-2 py-0.5 rounded-full ${cash.ok ? 'bg-[#2bb297]/15 text-[#1a8a72]' : 'bg-[#8c3a4b]/15 text-[#8c3a4b]'}`}>{cash.label}</span>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setViewing(c)} title="Ver cierre en pantalla" aria-label="Ver cierre" className="text-slate-600 border border-slate-300 hover:bg-slate-100 px-2 py-1 rounded-lg"><EyeIcon /></button>
                  <button onClick={() => pdf(c)} disabled={busyId === c.id} className="text-[10px] font-black text-slate-600 border border-slate-300 hover:bg-slate-100 px-2.5 py-1 rounded-lg uppercase">
                    PDF
                  </button>
                  {isNew(c) && (
                    <button onClick={() => onMarkSeen(c)} className="text-[10px] font-black text-white bg-[#2bb297] hover:bg-[#1a8a72] px-2.5 py-1 rounded-lg uppercase">
                      Marcar visto
                    </button>
                  )}
                </div>
              </div>

              <p className="text-[11px] font-bold text-slate-600 mt-1.5">
                {c.sentToAdmin > 0 && <span className="text-[#8a6a3f]">Enviado a la administradora: {formatCurrency(c.sentToAdmin)} · </span>}
                Queda en caja chica: {formatCurrency(c.fundKept ?? c.keptInBox)}
                {c.salesKept !== undefined && <> · Efectivo de ventas: {formatCurrency(c.salesKept)}</>}
                <span className="text-slate-400"> (abrió con {formatCurrency(c.openingCash)} + {formatCurrency(c.cashSales)} cobrado{(c.reservationCash || 0) > 0 ? ` + ${formatCurrency(c.reservationCash || 0)} en abonos` : ''}{c.purchasesTotal > 0 ? ` − ${formatCurrency(c.purchasesTotal)} en compras` : ''})</span>
              </p>
              <p className="text-[10px] text-slate-400 font-bold mt-1">
                {PAYMENT_METHODS.filter((m) => (c.byMethod?.[m.value] || 0) > 0).map((m) => `${m.label}: ${formatCurrency(c.byMethod[m.value])}`).join(' · ')}
                {c.cancelledCount > 0 && ` · ${c.cancelledCount} anulada(s)`}
              </p>
              {c.note && <p className="text-[11px] text-slate-600 font-bold mt-1">📝 {c.note}</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {viewing && <ClosingView closing={viewing} sales={sales} webSales={webSales} aliases={aliases} onClose={() => setViewing(null)} />}
    </div>
  );
};
