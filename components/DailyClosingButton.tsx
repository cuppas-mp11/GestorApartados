import React, { useState } from 'react';
import { CashPurchase, DailyClosing, Reservation, ReturnRecord, Sale } from '../types';
import { formatCurrency, formatDate, formatTodayLabel, getDayClosingTotals, getCashStatus, getDisplayName, getLocalDateStr, getPreviousClosing, getCashSalesSince, getReservationCashSince, getPurchasesSince, splitCash, PETTY_CASH_FUND, PAYMENT_METHODS } from '../utils';
import { ClosingView, EyeIcon } from './ClosingView';
import { buildDayReportPdf, dayReportFileName, downloadPdf, sharePdf } from '../reportPdf';

interface DailyClosingButtonProps {
  sales: Sale[];
  closings: DailyClosing[];
  purchases: CashPurchase[];
  reservations: Reservation[];
  returns?: ReturnRecord[];
  aliases: Record<string, string>;
  onSend: (input: { openingCash: number; fundCounted: number; salesCounted: number; sentToAdmin: number; note: string }) => Promise<DailyClosing>;
  // 'card' = tarjeta de Accesos rápidos (Inicio); 'button' = botón normal (sección Ventas)
  variant?: 'button' | 'card';
}

// Botón "Cerrar el día": la vendedora cuenta el efectivo de la caja, el sistema
// lo compara con lo que él calcula y envía el cierre a la administradora.
export const DailyClosingButton: React.FC<DailyClosingButtonProps> = ({ sales, closings, purchases, reservations, returns = [], aliases, onSend, variant = 'button' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [fundInput, setFundInput] = useState('');
  const [salesInput, setSalesInput] = useState('');
  const [opening, setOpening] = useState('');
  const [sent, setSent] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<DailyClosing | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfMsg, setPdfMsg] = useState('');
  const [viewing, setViewing] = useState<DailyClosing | null>(null);

  const today = getLocalDateStr();
  const totals = getDayClosingTotals(sales, today, returns);
  const existing = closings.find((c) => c.date === today);
  // Caja corriente: lo que quedó en caja en el cierre anterior es el efectivo de apertura de hoy.
  const previous = getPreviousClosing(closings, today);
  const cashSales = getCashSalesSince(sales, previous, today);
  const reservationCash = getReservationCashSince(reservations, previous, today);
  const purchasesTotal = getPurchasesSince(purchases, previous, today);
  const isFriday = new Date().getDay() === 5;

  const openingNum = previous ? previous.keptInBox : parseFloat(opening);
  const openingValid = previous ? true : opening.trim() !== '' && !isNaN(openingNum) && openingNum >= 0;
  const expectedCash = (openingValid ? openingNum : 0) + cashSales + reservationCash - purchasesTotal;

  const expected = splitCash(expectedCash);

  const parse = (v: string) => (v.trim() === '' ? NaN : parseFloat(v));
  const fundNum = parse(fundInput);
  const salesNum = parse(salesInput);
  const hasCounted = fundNum >= 0 && salesNum >= 0;
  const countedNum = hasCounted ? fundNum + salesNum : 0;
  const diff = hasCounted ? countedNum - expectedCash : 0;
  const diffOk = hasCounted && Math.abs(diff) < 0.01;
  // Cómo deben quedar los dos fondos con el dinero que de verdad hay.
  const actual = splitCash(countedNum);
  const toFund = hasCounted ? Math.round((actual.fund - fundNum) * 100) / 100 : 0;

  const sentNum = sent.trim() === '' ? 0 : parseFloat(sent);
  const sentValid = !isNaN(sentNum) && sentNum >= 0 && (!hasCounted || sentNum <= actual.sales + 0.001);

  const open = () => {
    setSaved(null);
    setError('');
    setPdfMsg('');
    setFundInput(existing?.fundCounted !== undefined ? String(existing.fundCounted) : '');
    setSalesInput(existing?.salesCounted !== undefined ? String(existing.salesCounted) : '');
    setOpening(existing && !previous ? String(existing.openingCash) : '');
    setSent(existing && existing.sentToAdmin > 0 ? String(existing.sentToAdmin) : '');
    setNote(existing?.note || '');
    setIsOpen(true);
  };

  const send = async () => {
    if (!openingValid) {
      setError('Escribe con cuánto efectivo abriste la caja hoy (si no había nada, pon 0).');
      return;
    }
    if (!hasCounted) {
      setError('Escribe lo que hay en la caja chica y en el efectivo de ventas (si no hay nada, pon 0).');
      return;
    }
    if (!sentValid) {
      setError('Solo se puede enviar efectivo de ventas; la caja chica no se envía.');
      return;
    }
    setSending(true);
    setError('');
    try {
      const result = await onSend({ openingCash: openingNum, fundCounted: fundNum, salesCounted: salesNum, sentToAdmin: sentNum, note: note.trim() });
      setSaved(result);
    } catch (err) {
      console.error(err);
      setError('No se pudo enviar el cierre. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setSending(false);
    }
  };

  const getPdf = async () => {
    const closing = saved || existing || undefined;
    return buildDayReportPdf(totals.daySales, today, aliases, closing);
  };

  const handleDownload = async () => {
    setPdfBusy(true);
    try {
      downloadPdf(await getPdf(), dayReportFileName(today));
    } finally {
      setPdfBusy(false);
    }
  };

  const handleShare = async () => {
    setPdfBusy(true);
    setPdfMsg('');
    try {
      const result = await sharePdf(await getPdf(), dayReportFileName(today), `Reporte de ventas ${formatDate(today)}`);
      if (result === 'downloaded') setPdfMsg('Este aparato no permite compartir directo, así que se descargó el PDF.');
    } finally {
      setPdfBusy(false);
    }
  };

  const closedTime = existing ? new Date(existing.closedAt).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' }) : '';

  return (
    <>
      {variant === 'card' ? (
        <button
          onClick={open}
          className="relative bg-white px-2 py-3 rounded-2xl border border-slate-200 hover:shadow-md hover:border-[#2bb297]/40 transition flex flex-col items-center justify-center text-center gap-1 min-h-[92px]"
        >
          <div className="bg-[#2bb297]/10 w-10 h-10 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-[#1a8a72]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <p className="font-black text-slate-800 text-[13px] leading-tight mt-1">Cerrar el día</p>
          <p className="text-[11px] text-slate-400 font-bold leading-tight">{existing ? `Enviado ${closedTime}` : 'Contar la caja'}</p>
        </button>
      ) : (
      <button
        onClick={open}
        className={`inline-flex font-black px-6 py-4 rounded-2xl transition text-sm items-center justify-center gap-2 shadow-sm uppercase tracking-wide border-2 ${
          existing
            ? 'bg-white border-[#2bb297] text-[#1a8a72] hover:bg-[#2bb297]/5'
            : 'bg-white border-slate-300 text-slate-700 hover:border-[#2bb297] hover:text-[#1a8a72]'
        }`}
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        {existing ? `Cierre enviado ${closedTime}` : 'Cerrar el día'}
      </button>
      )}

      {isOpen && (
        <div
        className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
        onMouseDown={(e) => { if (e.target === e.currentTarget) { setIsOpen(false); } }}
      >
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[92vh] overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50 flex-shrink-0">
              <div>
                <h2 className="text-lg font-black text-slate-800">Cerrar el día</h2>
                <p className="text-xs font-black text-[#8a6a3f] mt-0.5">{formatTodayLabel()}</p>
              </div>
              <button onClick={() => setIsOpen(false)} className="text-slate-400 hover:text-slate-600 text-xl leading-none">×</button>
            </div>

            {saved ? (
              <div className="p-5 space-y-4 overflow-y-auto">
                <div className="bg-[#2bb297]/10 border border-[#2bb297]/30 rounded-xl p-4 text-center">
                  <p className="text-sm font-black text-[#1a8a72]">✓ Cierre enviado a la administradora</p>
                  <p className={`text-xs font-black mt-1 ${getCashStatus(saved).ok ? 'text-[#1a8a72]' : 'text-[#8c3a4b]'}`}>
                    Efectivo: {getCashStatus(saved).label}
                  </p>
                  <p className="text-[11px] font-bold text-slate-500 mt-1">
                    {saved.sentToAdmin > 0 && <>Enviado a la administradora: {formatCurrency(saved.sentToAdmin)} · </>}
                    Caja chica: <span className="font-black text-slate-700">{formatCurrency(saved.fundKept || 0)}</span> · Efectivo de ventas sin enviar: <span className="font-black text-slate-700">{formatCurrency(saved.salesKept || 0)}</span>
                  </p>
                </div>
                <p className="text-[11px] text-slate-500 font-bold">Si quieres, también puedes llevarte el reporte en PDF:</p>
                <div className="grid grid-cols-[auto_1fr_1fr] gap-3">
                  <button onClick={() => setViewing(saved)} title="Ver cierre en pantalla" aria-label="Ver cierre" className="px-4 py-3 border-2 border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl flex items-center justify-center"><EyeIcon /></button>
                  <button onClick={handleDownload} disabled={pdfBusy} className="py-3 bg-slate-800 hover:bg-slate-700 disabled:bg-slate-300 text-white text-xs font-black rounded-xl uppercase tracking-wide transition">
                    Descargar PDF
                  </button>
                  <button onClick={handleShare} disabled={pdfBusy} className="py-3 bg-[#2bb297] hover:bg-[#1a8a72] disabled:bg-slate-300 text-white text-xs font-black rounded-xl uppercase tracking-wide transition">
                    Compartir PDF
                  </button>
                </div>
                {pdfMsg && <p className="text-[10px] font-bold text-slate-400">{pdfMsg}</p>}
                <button onClick={() => setIsOpen(false)} className="w-full py-2.5 bg-slate-200 text-slate-600 text-xs font-black rounded-xl uppercase tracking-wide">
                  Listo
                </button>
              </div>
            ) : (
              <>
                <div className="p-5 space-y-4 overflow-y-auto">
                  {existing && (
                    <div className="bg-[#c9a876]/10 border border-[#c9a876]/30 rounded-xl px-3 py-2">
                      <p className="text-[11px] font-bold text-[#8a6a3f]">
                        Ya enviaste un cierre hoy a las {closedTime} ({getDisplayName(existing.closedByEmail, aliases)}). Si hubo más ventas después, puedes actualizarlo.
                      </p>
                    </div>
                  )}

                  <div className="bg-slate-50 rounded-xl p-4 space-y-1.5">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Lo que dice el sistema</p>
                    <div className="flex justify-between text-sm"><span className="font-bold text-slate-600">Ventas</span><span className="font-black text-slate-800">{totals.salesCount}</span></div>
                    <div className="flex justify-between text-sm"><span className="font-bold text-slate-600">Prendas</span><span className="font-black text-slate-800">{totals.itemsCount}</span></div>
                    {PAYMENT_METHODS.map((m) => (totals.byMethod[m.value] || 0) > 0 && (
                      <div key={m.value} className="flex justify-between text-sm">
                        <span className="font-bold text-slate-500">{m.label}</span>
                        <span className="font-black text-slate-700">{formatCurrency(totals.byMethod[m.value])}</span>
                      </div>
                    ))}
                    <div className="flex justify-between text-sm border-t border-slate-200 pt-1.5 mt-1">
                      <span className="font-black text-slate-700 uppercase">Total vendido</span>
                      <span className="font-black text-[#1a8a72]">{formatCurrency(totals.totalSold)}</span>
                    </div>
                    {totals.returnsTotal > 0 && (
                      <>
                        <div className="flex justify-between text-sm">
                          <span className="font-bold text-slate-500">Devoluciones <span className="text-[10px] text-slate-400">(saldo a favor, sin efectivo)</span></span>
                          <span className="font-black text-[#8c3a4b]">−{formatCurrency(totals.returnsTotal)}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="font-black text-slate-700 uppercase">Ventas netas</span>
                          <span className="font-black text-[#1a8a72]">{formatCurrency(totals.totalSold - totals.returnsTotal)}</span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="border-2 border-[#2bb297]/30 rounded-xl p-4 space-y-3">
                    <p className="text-[10px] font-black text-[#1a8a72] uppercase tracking-widest">Efectivo</p>

                    {previous ? (
                      <div className="flex justify-between text-sm">
                        <span className="font-bold text-slate-500">Quedó en el último cierre <span className="text-[10px] text-slate-400">({formatDate(previous.date)}, ambos fondos)</span></span>
                        <span className="font-black text-slate-700">{formatCurrency(previous.keptInBox)}</span>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
                          Efectivo con el que abriste hoy, ambos fondos (Q) <span className="normal-case text-slate-400">— primer cierre</span>
                        </label>
                        <input
                          type="number" step="any" min="0" inputMode="decimal"
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-black text-center"
                          value={opening}
                          onChange={(e) => setOpening(e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                    )}
                    <div className="flex justify-between text-sm">
                      <span className="font-bold text-slate-500">+ Cobrado en efectivo{previous ? ' desde el último cierre' : ' hoy'}</span>
                      <span className="font-black text-slate-700">{formatCurrency(cashSales)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="font-bold text-slate-500">+ Abonos de apartados (efectivo)</span>
                      <span className="font-black text-slate-700">{formatCurrency(reservationCash)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="font-bold text-slate-500">− Compras</span>
                      <span className="font-black text-[#8c3a4b]">{purchasesTotal > 0 ? `-${formatCurrency(purchasesTotal)}` : formatCurrency(0)}</span>
                    </div>

                    <div className="border-t border-slate-200 pt-3">
                      <div className="flex justify-between text-sm">
                        <span className="font-black text-slate-700 uppercase">Caja chica: debe haber</span>
                        <span className="font-black text-[#1a8a72]">{formatCurrency(expected.fund)}</span>
                      </div>
                      {expected.missing > 0 && (
                        <p className="text-[10px] font-black text-[#8a6a3f]">Faltan {formatCurrency(expected.missing)} por reponer con las próximas ventas.</p>
                      )}
                      <div className="flex gap-2 mt-1.5">
                        <input
                          type="number" step="any" min="0" inputMode="decimal" aria-label="Contado en caja chica"
                          className="flex-1 min-w-0 px-3 py-2 border-2 border-[#2bb297]/40 rounded-xl text-base font-black text-center"
                          value={fundInput} onChange={(e) => setFundInput(e.target.value)} placeholder="Lo que hay"
                        />
                        <button type="button" onClick={() => setFundInput(String(Math.max(0, expected.fund)))} className="px-3 rounded-xl border-2 border-[#2bb297]/40 text-[11px] font-black text-[#1a8a72] whitespace-nowrap">
                          ✓ Está completo
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-sm">
                        <span className="font-black text-slate-700 uppercase">Efectivo de ventas: debe haber</span>
                        <span className="font-black text-[#1a8a72]">{formatCurrency(expected.sales)}</span>
                      </div>
                      <input
                        type="number" step="any" min="0" inputMode="decimal" aria-label="Contado en efectivo de ventas"
                        className="mt-1.5 w-full px-3 py-2 border-2 border-[#2bb297]/40 rounded-xl text-base font-black text-center"
                        value={salesInput} onChange={(e) => setSalesInput(e.target.value)} placeholder="Cuenta lo que hay"
                      />
                    </div>

                    {hasCounted && (
                      <p className={`text-sm font-black text-center rounded-lg py-2 ${diffOk ? 'bg-[#2bb297]/10 text-[#1a8a72]' : 'bg-[#8c3a4b]/10 text-[#8c3a4b]'}`}>
                        {diffOk ? '✓ Cuadra' : diff > 0 ? `Sobran ${formatCurrency(diff)}` : `Faltan ${formatCurrency(Math.abs(diff))}`}
                      </p>
                    )}
                    {hasCounted && Math.abs(toFund) >= 0.01 && (
                      <p className="text-[11px] font-black text-[#8a6a3f] bg-[#c9a876]/10 border border-[#c9a876]/30 rounded-lg px-2 py-1.5">
                        {toFund > 0
                          ? `Pasa ${formatCurrency(toFund)} del efectivo de ventas a la caja chica.`
                          : `Pasa ${formatCurrency(-toFund)} de la caja chica al efectivo de ventas.`}
                      </p>
                    )}

                    <div className="border-t border-slate-200 pt-3">
                      <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
                        Efectivo de ventas que se envía a la administradora (Q) <span className="normal-case text-slate-400">— opcional</span>
                      </label>
                      {isFriday && (
                        <p className="text-[10px] font-black text-[#8a6a3f] bg-[#c9a876]/10 border border-[#c9a876]/30 rounded-lg px-2 py-1 mb-1.5">
                          Hoy es viernes: separa el efectivo que se envía a la administradora.
                        </p>
                      )}
                      <input
                        type="number" step="any" min="0" inputMode="decimal"
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-black text-center"
                        value={sent}
                        onChange={(e) => setSent(e.target.value)}
                        placeholder="0.00 (dejar vacío si hoy no se envía nada)"
                      />
                      {hasCounted && actual.sales > 0 && (
                        <button type="button" onClick={() => setSent(String(actual.sales))} className="mt-1.5 text-[10px] font-black text-[#2bb297] hover:text-[#1a8a72] uppercase">
                          Enviar todo el efectivo de ventas ({formatCurrency(actual.sales)})
                        </button>
                      )}
                      {!sentValid && hasCounted && (
                        <p className="text-[10px] font-bold text-[#8c3a4b] mt-1">Solo se puede enviar efectivo de ventas: máximo {formatCurrency(actual.sales)}.</p>
                      )}
                    </div>

                    {hasCounted && sentValid && (
                      <div className="bg-slate-50 rounded-lg px-3 py-2 text-sm space-y-1">
                        <div className="flex justify-between">
                          <span className="font-black text-slate-600 uppercase">Queda en caja chica</span>
                          <span className="font-black text-slate-800">{formatCurrency(actual.fund)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-bold text-slate-500">Efectivo de ventas sin enviar</span>
                          <span className="font-black text-slate-700">{formatCurrency(actual.sales - sentNum)}</span>
                        </div>
                        {actual.missing > 0 && <p className="text-[10px] font-black text-[#8a6a3f]">Caja chica incompleta: faltan {formatCurrency(actual.missing)} de {formatCurrency(PETTY_CASH_FUND)}.</p>}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Nota (opcional)</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Ej. Algo que la administradora deba saber"
                    />
                  </div>

                  {error && <p className="text-[11px] text-[#8c3a4b] font-bold bg-[#8c3a4b]/10 border border-[#8c3a4b]/20 rounded-xl px-3 py-2">⚠️ {error}</p>}
                </div>

                <div className="p-4 border-t border-slate-100 bg-slate-50 flex gap-3 flex-shrink-0">
                  <button onClick={() => setIsOpen(false)} className="flex-1 py-3 bg-slate-200 text-slate-600 text-xs font-black rounded-xl uppercase tracking-wide">Cancelar</button>
                  <button
                    onClick={send}
                    disabled={sending}
                    className="flex-[2] py-3 bg-[#2bb297] hover:bg-[#1a8a72] disabled:bg-slate-300 text-white text-sm font-black rounded-xl uppercase tracking-wide transition shadow-sm"
                  >
                    {sending ? 'Enviando...' : existing ? 'Actualizar cierre' : 'Enviar cierre'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {viewing && <ClosingView closing={viewing} sales={sales} aliases={aliases} onClose={() => setViewing(null)} />}
    </>
  );
};
