import React, { useMemo, useState } from 'react';
import { WebCredit, WebPackage, WebItem, WebSale, WebSaleItem, WebSettings, SalePayment, PaymentMethod, UnitCostItem, InventoryItem } from '../types';
import { formatCurrency, formatDate, generateId, getDisplayName, getLocalDateStr, getWebSaleItemsTotal, getWebSaleTotal, getWebSalesInRange, paymentMethodLabel, normalizeText, buildCodePrefix, buildAltCodePrefix } from '../utils';
import { confirmDialog } from './ConfirmDialog';
import { GarmentPicker } from './GarmentPicker';
import { QtyStepper } from './QtyStepper';

interface Props {
  webSales: WebSale[];
  packages: WebPackage[];
  webItems: WebItem[];
  webSettings: WebSettings;
  aliases: Record<string, string>;
  onAddSale: (sale: Omit<WebSale, 'id' | 'correlative' | 'createdByEmail' | 'status'>) => Promise<void>;
  onCancelSale: (id: string) => Promise<void>;
  onSaveItem: (item: WebItem) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onSaveSettings: (s: WebSettings) => Promise<void>;
  webCredits: WebCredit[];
  onAdjustCredit: (input: { id?: string; name: string; phone?: string; amount: number; note: string }) => Promise<void>;
  startWithForm?: boolean; // viene del acceso rápido de Inicio
  onFormConsumed?: () => void;
  storeCatalog: InventoryItem[]; // solo para crear "BLU-60w" a partir de "BLU-60"
}

const METHODS: PaymentMethod[] = ['cash', 'transfer', 'card', 'other', 'balance'];
const num = (v: string) => { const n = parseFloat(v.replace(',', '.')); return isNaN(n) ? 0 : n; };
const inputCls = 'w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-medium bg-white';
const labelCls = 'block text-[10px] font-black text-slate-400 uppercase mb-1 ml-1 tracking-widest';

type Tab = 'ventas' | 'catalogo' | 'saldos' | 'costos';

export const WebSalesPage: React.FC<Props> = (p) => {
  const [tab, setTab] = useState<Tab>('ventas');
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-black text-slate-800">Ventas web</h2>
        <p className="text-[11px] font-bold text-[#8c3a4b]/70 uppercase tracking-widest">Solo administradora · independiente de la tienda</p>
      </div>
      <div className="flex gap-1 bg-slate-100 p-1 rounded-xl w-fit">
        {([['ventas', 'Ventas'], ['catalogo', 'Catálogo web'], ['saldos', 'Saldos a favor'], ['costos', 'Costos web']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-1.5 rounded-lg text-xs font-black transition ${tab === k ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{l}</button>
        ))}
      </div>
      {tab === 'ventas' && <SalesTab {...p} />}
      {tab === 'catalogo' && <CatalogTab {...p} />}
      {tab === 'saldos' && <CreditsTab {...p} />}
      {tab === 'costos' && <CostsTab {...p} />}
    </div>
  );
};

// ---------------------------------------------------------------- VENTAS
const SalesTab: React.FC<Props> = ({ packages, webSales, webItems, webCredits, aliases, onAddSale, onCancelSale, startWithForm, onFormConsumed }) => {
  const [open, setOpen] = useState(!!startWithForm);
  React.useEffect(() => { if (startWithForm) onFormConsumed?.(); }, []); // eslint-disable-line
  const [start, setStart] = useState(() => { const d = new Date(); return getLocalDateStr(new Date(d.getFullYear(), d.getMonth(), 1)); });
  const [end, setEnd] = useState(getLocalDateStr());
  const range = getWebSalesInRange(webSales, start, end);
  const list = webSales.filter((s) => { const d = getLocalDateStr(s.date); return d >= start && d <= end; }).sort((a, b) => b.correlative - a.correlative);
  const total = range.reduce((a, s) => a + getWebSaleTotal(s), 0);
  const units = range.reduce((a, s) => a + s.items.reduce((x, i) => x + i.quantity, 0), 0);

  return (
    <div className="space-y-4">
      <button onClick={() => setOpen(true)} className="bg-[#8c3a4b] hover:bg-[#6f2e3c] text-white font-black px-5 py-3 rounded-xl text-sm uppercase tracking-wide">+ Venta web nueva</button>
      <div className="bg-white border border-slate-200 rounded-2xl p-4">
        <div className="grid grid-cols-2 gap-2 mb-3">
          <div><label className={labelCls}>Desde</label><input type="date" className={inputCls} value={start} max={end} onChange={(e) => setStart(e.target.value)} /></div>
          <div><label className={labelCls}>Hasta</label><input type="date" className={inputCls} value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></div>
        </div>
        <p className="text-sm font-black text-[#1a8a72]">{formatCurrency(total)} <span className="text-[11px] text-slate-400 font-bold">· {range.length} venta(s) · {units} prenda(s)</span></p>
      </div>
      <div className="space-y-2">
        {list.length === 0 && <p className="text-center text-xs font-bold text-slate-400 py-6">No hay ventas web en este rango.</p>}
        {list.map((s) => {
          const cancelled = s.status === 'CANCELLED';
          return (
            <div key={s.id} className={`bg-white border border-slate-200 rounded-2xl p-4 ${cancelled ? 'opacity-60' : ''}`}>
              <div className="flex justify-between gap-3">
                <div>
                  <p className="text-xs font-black text-slate-400">#{s.correlative} · {formatDate(s.date)}{cancelled && <span className="ml-2 text-[#8c3a4b]">ANULADA</span>}</p>
                  <p className="text-sm font-black text-slate-800">{s.customerName || 'Sin nombre'}</p>
                  <ul className="text-xs text-slate-600 font-medium mt-1 space-y-0.5">
                    {s.items.map((i) => <li key={i.id}>{i.quantity}× {i.code} · {i.name} — {formatCurrency(i.pricePerUnit * i.quantity - (i.discount || 0))}</li>)}
                  </ul>
                  <p className="text-[10px] font-bold text-slate-400 mt-1.5">
                    {s.payments.map((x) => `${paymentMethodLabel(x.method)} ${formatCurrency(x.amount)}`).join(' + ')}
                    {s.storePickup && (() => {
                      const pk = packages.find((x) => x.id === s.id);
                      const state = { PENDING_SEND: 'por enviar', SENT: 'enviado', RECEIVED: 'en tienda', DELIVERED: 'entregado', CANCELLED: 'anulado' }[pk?.status || 'PENDING_SEND'];
                      const paid = (pk?.payments || []).map((x) => `${paymentMethodLabel(x.method)} ${formatCurrency(x.amount)}`).join(' + ');
                      return `${s.payOnPickup ? (paid ? paid : 'Paga al recoger') : ''} · Paquete ${state}`;
                    })()}
                    {s.shippingMode === 'included' && ` · envío ${formatCurrency(s.shippingCharged)} (costo ${formatCurrency(s.shippingCost)})`}
                    {s.trackingNumber && ` · guía ${s.trackingNumber}`}
                  </p>
                  {(s.phone || s.address || s.department) && <p className="text-[10px] font-bold text-slate-400">{[s.phone, s.address, s.department].filter(Boolean).join(' · ')}</p>}
                  {s.note && <p className="text-[10px] font-bold text-slate-400 italic">{s.note}</p>}
                  <p className="text-[9px] font-bold text-slate-300 mt-1">Registró: {getDisplayName(s.createdByEmail, aliases)}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-lg font-black text-[#1a8a72]">{formatCurrency(getWebSaleTotal(s))}</p>
                  {!cancelled && (
                    <button onClick={async () => { if (await confirmDialog('¿Anular esta venta web?', { danger: true, confirmLabel: 'Anular' })) await onCancelSale(s.id); }} className="text-[10px] font-black text-[#8c3a4b] underline mt-1">Anular</button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {open && <SaleForm webItems={webItems} webCredits={webCredits} onClose={() => setOpen(false)} onAdd={onAddSale} />}
    </div>
  );
};

interface Row { id: string; itemId: string; qty: number; price: string; discount: string }

const SaleForm: React.FC<{ webItems: WebItem[]; webCredits: WebCredit[]; onClose: () => void; onAdd: Props['onAddSale'] }> = ({ webItems, webCredits, onClose, onAdd }) => {
  const todayStr = getLocalDateStr();
  const [date, setDate] = useState(todayStr);
  const [rows, setRows] = useState<Row[]>([{ id: generateId(), itemId: '', qty: 1, price: '', discount: '' }]);
  const [shipMode, setShipMode] = useState<'none' | 'included'>('none');
  const [shipCost, setShipCost] = useState('');
  const [balCredit, setBalCredit] = useState<string>(''); // id del saldo usado (pago único con saldo)
  const [combCredit, setCombCredit] = useState<string>('');
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [combined, setCombined] = useState(false);
  const [camounts, setCamounts] = useState<Partial<Record<PaymentMethod, string>>>({});
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [dept, setDept] = useState('');
  const [tracking, setTracking] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pickup, setPickup] = useState(false);
  const [payLater, setPayLater] = useState(false);

  // El catálogo web se adapta a la forma que espera el selector de prendas.
  const options = useMemo(() => webItems.map((w) => ({ inv: { id: w.id, code: w.code, name: w.name, basePrice: w.price } as InventoryItem, stock: 0 })), [webItems]);

  const lineTotal = (r: Row) => Math.max(0, num(r.price) * r.qty - num(r.discount));
  const itemsTotal = rows.reduce((a, r) => a + (r.itemId ? lineTotal(r) : 0), 0);
  const charged = shipMode === 'included' ? num(shipCost) : 0;
  const due = itemsTotal + charged;
  const combinedTotal = METHODS.reduce((a, m) => a + (camounts[m] !== undefined ? num(camounts[m]!) : 0), 0);

  const pick = (rowId: string, itemId: string) => {
    const it = webItems.find((w) => w.id === itemId);
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, itemId, price: it ? String(it.price) : r.price } : r)));
  };

  const submit = async () => {
    setError('');
    const valid = rows.filter((r) => r.itemId);
    if (valid.length === 0) { setError('Agrega al menos una prenda.'); return; }
    if (due <= 0) { setError('El total de la venta debe ser mayor a 0.'); return; }
    if (pickup && !name.trim()) { setError('Para recoger en tienda escribe el nombre de la clienta.'); return; }
    const later = pickup && payLater;
    let payList: { method: PaymentMethod; amount: number; customerId?: string; customerName?: string }[];
    if (later) {
      payList = [];
    } else if (combined) {
      payList = METHODS.filter((m) => camounts[m] !== undefined && num(camounts[m]!) > 0).map((m) => {
        if (m !== 'balance') return { method: m, amount: num(camounts[m]!) };
        const c = webCredits.find((x) => x.id === combCredit);
        return { method: m, amount: num(camounts[m]!), customerId: c?.id, customerName: c?.name };
      });
      const bp = payList.find((x) => x.method === 'balance');
      if (bp) {
        const c = webCredits.find((x) => x.id === bp.customerId);
        if (!c) { setError('Elige la clienta del saldo a favor.'); return; }
        if (bp.amount > c.balance + 0.009) { setError(`El saldo de ${c.name} es ${formatCurrency(c.balance)}.`); return; }
      }
      const sum = payList.reduce((a, x) => a + x.amount, 0);
      if (payList.length < 2 || Math.abs(sum - due) > 0.009) { setError(`Los pagos combinados deben sumar ${formatCurrency(due)} (ahora suman ${formatCurrency(sum)}).`); return; }
    } else {
      if (!method) { setError('Selecciona un método de pago.'); return; }
      if (method === 'balance') {
        const c = webCredits.find((x) => x.id === balCredit);
        if (!c) { setError('Elige la clienta del saldo a favor.'); return; }
        if (c.balance + 0.009 < due) { setError(`El saldo de ${c.name} (${formatCurrency(c.balance)}) no alcanza para ${formatCurrency(due)}. Usa "Pago combinado".`); return; }
        payList = [{ method, amount: due, customerId: c.id, customerName: c.name }];
      } else payList = [{ method, amount: due }];
    }
    if (shipMode === 'included' && !(num(shipCost) > 0)) { setError('Escribe lo que cobra la mensajería, o cambia a "Sin envío".'); return; }
    const [y, m, d] = date.split('-').map(Number);
    const when = date === todayStr ? new Date().toISOString() : new Date(y, m - 1, d, 12, 0, 0).toISOString();
    const items: WebSaleItem[] = valid.map((r) => {
      const it = webItems.find((w) => w.id === r.itemId)!;
      return { id: generateId(), itemId: it.id, code: it.code, name: it.name, quantity: r.qty, pricePerUnit: num(r.price), discount: num(r.discount), ...(it.cost !== undefined ? { cost: it.cost } : {}) };
    });
    const payments: SalePayment[] = payList.map((x) => ({ id: generateId(), method: x.method, amount: x.amount, ...(x.customerId ? { customerId: x.customerId, customerName: x.customerName } : {}) }));
    setSaving(true);
    try {
      await onAdd({
        date: when, items, payments,
        ...(pickup ? { storePickup: true, payOnPickup: later } : {}),
        shippingMode: shipMode, shippingCharged: shipMode === 'included' ? num(shipCost) : 0, shippingCost: shipMode === 'included' ? num(shipCost) : 0,
        ...(name.trim() ? { customerName: name.trim() } : {}), ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(address.trim() ? { address: address.trim() } : {}), ...(dept.trim() ? { department: dept.trim() } : {}),
        ...(tracking.trim() ? { trackingNumber: tracking.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {}),
      });
      onClose();
    } catch (e) {
      console.error(e);
      setError('No se pudo guardar. Intenta de nuevo.');
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] overflow-hidden flex flex-col">
        <div className="p-5 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
          <div>
            <h3 className="text-lg font-black text-slate-800">Venta web nueva</h3>
            <p className="text-xs font-black text-[#1a8a72]">Total: {formatCurrency(due)}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">×</button>
        </div>
        <div className="p-5 overflow-y-auto space-y-5">
          {webItems.length === 0 && <p className="text-xs font-bold text-[#8a6a3f] bg-[#c9a876]/10 border border-[#c9a876]/30 rounded-lg p-3">Primero agrega prendas en la pestaña "Catálogo web".</p>}
          <div><label className={labelCls}>Fecha de la venta</label><input type="date" className={inputCls} value={date} max={todayStr} onChange={(e) => setDate(e.target.value || todayStr)} /></div>

          <div className="space-y-3">
            {rows.map((r) => (
              <div key={r.id} className="border border-slate-200 rounded-xl p-3 space-y-2">
                <GarmentPicker options={options} value={r.itemId} onChange={(id) => pick(r.id, id)} hideStock placeholder="-- Prenda web --" />
                <div className="grid grid-cols-2 gap-2 items-end">
                  <div className="col-span-2"><label className={labelCls}>Cantidad</label><QtyStepper value={r.qty} onChange={(n) => setRows((p) => p.map((x) => (x.id === r.id ? { ...x, qty: n } : x)))} /></div>
                  <div><label className={labelCls}>Precio c/u</label><input inputMode="decimal" className={inputCls} value={r.price} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? { ...x, price: e.target.value } : x)))} /></div>
                  <div><label className={labelCls}>Descuento Q</label><input inputMode="decimal" className={inputCls} value={r.discount} placeholder="0" onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? { ...x, discount: e.target.value } : x)))} /></div>
                </div>
                <div className="flex justify-between text-xs font-bold text-slate-500">
                  <span>{formatCurrency(lineTotal(r))}</span>
                  {rows.length > 1 && <button className="text-[#8c3a4b] underline" onClick={() => setRows((p) => p.filter((x) => x.id !== r.id))}>Quitar</button>}
                </div>
              </div>
            ))}
            <button className="text-xs font-black text-[#1a8a72] underline" onClick={() => setRows((p) => [...p, { id: generateId(), itemId: '', qty: 1, price: '', discount: '' }])}>+ Agregar otra prenda</button>
          </div>

          <div>
            <label className={labelCls}>Envío</label>
            <div className="flex flex-wrap gap-2 mb-2">
              <button onClick={() => setShipMode('none')} className={`px-3 py-1.5 rounded-lg text-xs font-black border ${shipMode === 'none' ? 'bg-slate-800 text-white border-slate-800' : 'border-slate-200 text-slate-500'}`}>Sin envío / paga al mensajero</button>
              <button onClick={() => setShipMode('included')} className={`px-3 py-1.5 rounded-lg text-xs font-black border ${shipMode === 'included' ? 'bg-slate-800 text-white border-slate-800' : 'border-slate-200 text-slate-500'}`}>Cobré el envío con la compra</button>
            </div>
            {shipMode === 'included' && (
              <div className="space-y-1.5">
                <label className={labelCls}>Lo que cobra la mensajería (Q)</label>
                <input inputMode="decimal" className={`${inputCls} max-w-[180px]`} value={shipCost} placeholder="Ej. 30" onChange={(e) => setShipCost(e.target.value)} />
                <p className="text-[10px] font-bold text-slate-400 leading-snug">
                  La clienta paga prendas {formatCurrency(itemsTotal)} + envío {formatCurrency(charged)} = {formatCurrency(due)}. El envío se le paga a la mensajería, así que no cambia tu ganancia.
                </p>
              </div>
            )}
          </div>

          <div className="border border-[#8c3a4b]/25 bg-[#8c3a4b]/5 rounded-xl p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm font-black text-slate-700 cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-[#8c3a4b]" checked={pickup} onChange={(e) => setPickup(e.target.checked)} />
              Se recoge en la tienda
            </label>
            {pickup && (
              <div className="grid grid-cols-2 gap-2">
                {([[false, 'Ya pagó'], [true, 'Paga al recoger']] as [boolean, string][]).map(([v, l]) => (
                  <button key={l} type="button" onClick={() => setPayLater(v)} className={`py-2 rounded-lg text-xs font-black border ${payLater === v ? 'bg-slate-800 text-white border-slate-800' : 'border-slate-200 bg-white text-slate-500'}`}>{l}</button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-slate-900 p-4 rounded-2xl shadow-xl flex justify-between items-center">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total a cobrar{charged > 0 ? ' (prendas + envío)' : ''}</span>
            <span className="text-xl font-black text-white">{formatCurrency(due)}</span>
          </div>

          <div className={pickup && payLater ? 'hidden' : ''}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mr-1">Método de pago →</span>
              {([['cash', 'EF'], ['card', 'TC'], ['transfer', 'DEP']] as [PaymentMethod, string][]).map(([m, short]) => {
                const active = !combined && method === m;
                return (
                  <button key={m} type="button" disabled={due <= 0 || saving} onClick={() => { setMethod(m); setCombined(false); }} title={paymentMethodLabel(m)}
                    className={`w-12 h-12 rounded-full border-2 disabled:opacity-40 flex items-center justify-center text-[10px] font-black transition ${active ? 'border-[#2bb297] bg-[#2bb297] text-white' : 'border-slate-200 hover:border-[#2bb297] text-slate-500 hover:text-[#1a8a72] hover:bg-[#2bb297]/5'}`}>
                    {short}
                  </button>
                );
              })}
              <button type="button" disabled={due <= 0 || saving} onClick={() => { setMethod('balance'); setCombined(false); }}
                className={`px-4 py-3 rounded-xl border-2 disabled:opacity-40 text-[10px] font-black uppercase tracking-wide transition ${!combined && method === 'balance' ? 'border-[#c9a876] bg-[#c9a876] text-white' : 'border-[#c9a876]/50 hover:border-[#c9a876] bg-[#c9a876]/10 text-[#8a6a3f]'}`}>
                Saldo a favor
              </button>
              <button type="button" disabled={due <= 0 || saving} onClick={() => { setCombined(true); setMethod(null); }}
                className={`px-4 py-3 rounded-xl border-2 disabled:opacity-40 text-[10px] font-black uppercase tracking-wide transition ${combined ? 'border-slate-700 bg-slate-700 text-white' : 'border-slate-700/30 hover:border-slate-700 bg-slate-700/5 text-slate-700'}`}>
                Pago combinado
              </button>
            </div>
            <p className="mt-2 text-[10px] font-bold text-slate-400">EF= efectivo · TC=tarjeta · DEP=depósito o transferencia — elige el método y presiona "Guardar venta".</p>

            {!combined && method === 'balance' && (
              <div className="mt-3">
                <label className={labelCls}>Clienta con saldo a favor (web)</label>
                <select className={inputCls} value={balCredit} onChange={(e) => setBalCredit(e.target.value)}>
                  <option value="">-- Elegir --</option>
                  {webCredits.filter((c) => c.balance > 0).map((c) => <option key={c.id} value={c.id}>{c.name} · {formatCurrency(c.balance)}</option>)}
                </select>
                {webCredits.filter((c) => c.balance > 0).length === 0 && <p className="text-[10px] font-bold text-[#8a6a3f] mt-1">No hay saldos a favor web. Se crean en la pestaña "Saldos a favor".</p>}
              </div>
            )}
            {combined && (
              <div className="mt-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3">Marca los métodos que se combinan y su monto — deben sumar {formatCurrency(due)}</p>
                <div className="space-y-2">
                  {METHODS.map((m) => {
                    const active = camounts[m] !== undefined;
                    return (
                      <div key={m}>
                      <div className="flex items-center gap-2">
                        <div className="w-44 shrink-0">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={active} className="w-4 h-4 accent-[#2bb297]"
                            onChange={(e) => setCamounts((prev) => { const n = { ...prev }; if (e.target.checked) n[m] = ''; else delete n[m]; return n; })} />
                          <span className="text-xs font-bold text-slate-700">{paymentMethodLabel(m)}</span>
                        </label>
                        </div>
                        {active && <input type="number" min="0" step="any" className="w-28 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-bold text-right" value={camounts[m]} placeholder="0.00"
                          onChange={(e) => setCamounts((prev) => ({ ...prev, [m]: e.target.value }))} />}
                      </div>
                      {m === 'balance' && active && (
                        <select className={`${inputCls} mt-1.5 ml-6 !w-[calc(100%-1.5rem)]`} value={combCredit} onChange={(e) => setCombCredit(e.target.value)}>
                          <option value="">-- Clienta con saldo --</option>
                          {webCredits.filter((c) => c.balance > 0).map((c) => <option key={c.id} value={c.id}>{c.name} · {formatCurrency(c.balance)}</option>)}
                        </select>
                      )}
                      </div>
                    );
                  })}
                </div>
                <div className={`mt-3 text-[11px] font-medium ${Math.abs(combinedTotal - due) < 0.01 ? 'text-[#1a8a72]' : 'text-[#8c3a4b]'}`}>
                  Suma actual: {formatCurrency(combinedTotal)} de {formatCurrency(due)}{Math.abs(combinedTotal - due) < 0.01 ? <span className="font-black"> ✓</span> : combinedTotal < due ? <span className="font-black"> — faltan {formatCurrency(due - combinedTotal)}</span> : <span className="font-black"> — sobran {formatCurrency(combinedTotal - due)}</span>}
                </div>
              </div>
            )}
          </div>

          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Datos de la clienta (opcionales)</p>
            <div className="grid grid-cols-2 gap-2">
              <input className={inputCls} placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} />
              <input className={inputCls} placeholder="Teléfono" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <input className={`${inputCls} col-span-2`} placeholder="Dirección" value={address} onChange={(e) => setAddress(e.target.value)} />
              <input className={inputCls} placeholder="Departamento" value={dept} onChange={(e) => setDept(e.target.value)} />
              <input className={inputCls} placeholder="N° de guía" value={tracking} onChange={(e) => setTracking(e.target.value)} />
              <input className={`${inputCls} col-span-2`} placeholder="Nota" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
          {error && <p className="text-xs font-bold text-[#8c3a4b]">{error}</p>}
        </div>
        <div className="p-4 border-t bg-slate-50 flex gap-2">
          <button onClick={onClose} className="flex-1 py-3 rounded-xl border border-slate-200 text-slate-600 font-black text-sm">Cancelar</button>
          <button disabled={saving} onClick={submit} className="flex-1 py-3 rounded-xl bg-[#8c3a4b] hover:bg-[#6f2e3c] text-white font-black text-sm disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar venta'}</button>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- CATÁLOGO
const CatalogTab: React.FC<Props> = ({ webItems, storeCatalog, onSaveItem, onDeleteItem }) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [q, setQ] = useState('');
  const [fromStore, setFromStore] = useState('');
  const [error, setError] = useState('');

  const fixCode = (c: string) => { const t = c.trim(); return t && !/w$/i.test(t) ? `${t}w` : t; };
  const useStore = (id: string) => {
    setFromStore(id);
    const it = storeCatalog.find((i) => i.id === id);
    if (it) { setName(it.name); setCode(''); }
  };
  // El código se arma solo: 3 letras del nombre + precio web + "w" (Blusa a Q60 → BLU-60w).
  // Si la prenda ya existe en la tienda con ese nombre se usa su mismo prefijo.
  const suggestedCode = (() => {
    const key = normalizeText(name.trim());
    if (!key) return '';
    const known = [...storeCatalog, ...webItems.map((w) => ({ code: w.code.replace(/w$/i, ''), name: w.name }))].filter((i) => i.code.includes('-'));
    const counts: Record<string, number> = {};
    known.filter((i) => normalizeText(i.name.trim()) === key).forEach((i) => { const pf = i.code.split('-')[0].toUpperCase(); counts[pf] = (counts[pf] || 0) + 1; });
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    const usedByOther = (pf: string) => known.some((i) => i.code.split('-')[0].toUpperCase() === pf && normalizeText(i.name.trim()) !== key);
    let prefix = best || buildCodePrefix(name);
    if (!best && prefix && usedByOther(prefix)) {
      const alt = buildAltCodePrefix(name);
      prefix = alt && !usedByOther(alt) ? alt : '';
    }
    if (!prefix) return '';
    const pr = num(price);
    return pr > 0 ? `${prefix}-${pr}w` : '';
  })();
  const codeVal = code !== '' ? code : suggestedCode;
  const add = async () => {
    setError('');
    const c = fixCode(codeVal);
    if (!c || !name.trim() || !(num(price) > 0)) { setError('Escribe el nombre y el precio web; el código se arma solo.'); return; }
    if (webItems.some((w) => normalizeText(w.code) === normalizeText(c))) { setError(`Ya existe ${c} en el catálogo web.`); return; }
    await onSaveItem({ id: generateId(), code: c, name: name.trim(), price: num(price), ...(cost.trim() ? { cost: num(cost) } : {}), createdAt: new Date().toISOString() });
    setCode(''); setName(''); setPrice(''); setCost(''); setFromStore('');
  };
  const shown = [...webItems].filter((w) => !q.trim() || normalizeText(`${w.code} ${w.name}`).includes(normalizeText(q.trim()))).sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true }));
  const storeOptions = storeCatalog.map((i) => ({ inv: i, stock: 0 }));

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Nueva prenda web</p>
        <div>
          <label className={labelCls}>Partir de una prenda de la tienda (opcional)</label>
          <GarmentPicker options={storeOptions} value={fromStore} onChange={useStore} hideStock placeholder="-- Copiar nombre y código --" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className={labelCls}>Nombre de la prenda</label><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Blusa" /></div>
          <div><label className={labelCls}>Precio web</label><input inputMode="decimal" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} /></div>
          <div>
            <label className={labelCls}>Código (se arma solo)</label>
            <input className={inputCls} value={codeVal} onChange={(e) => setCode(e.target.value)} onBlur={() => code && setCode(fixCode(code))} placeholder="BLU-60w" />
            {code !== '' && <button type="button" onClick={() => setCode('')} className="text-[10px] font-bold text-slate-400 underline mt-1">Volver al código automático</button>}
          </div>
          <div><label className={labelCls}>Costo de la prenda (opcional)</label><input inputMode="decimal" className={inputCls} value={cost} onChange={(e) => setCost(e.target.value)} placeholder="vacío = igual que tienda" /></div>
        </div>
        {error && <p className="text-xs font-bold text-[#8c3a4b]">{error}</p>}
        <button onClick={add} className="bg-slate-800 hover:bg-slate-900 text-white font-black text-xs uppercase tracking-wide px-4 py-2.5 rounded-xl">Agregar al catálogo web</button>
      </div>
      <input className={inputCls} placeholder="Buscar en el catálogo web…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
        {shown.length === 0 && <p className="text-center text-xs font-bold text-slate-400 py-6">Aún no hay prendas web.</p>}
        {shown.map((w) => (
          <WebItemRow key={w.id} item={w} onSave={onSaveItem} onDelete={async () => { if (await confirmDialog(`¿Quitar ${w.code} del catálogo web? Las ventas ya registradas no cambian.`, { danger: true, confirmLabel: 'Quitar' })) await onDeleteItem(w.id); }} />
        ))}
      </div>
    </div>
  );
};

const WebItemRow: React.FC<{ item: WebItem; onSave: (i: WebItem) => Promise<void>; onDelete: () => void }> = ({ item, onSave, onDelete }) => {
  const [edit, setEdit] = useState(false);
  const [price, setPrice] = useState(String(item.price));
  const [cost, setCost] = useState(item.cost !== undefined ? String(item.cost) : '');
  if (!edit) {
    return (
      <div className="flex items-center justify-between px-4 py-3 gap-3">
        <div className="min-w-0">
          <p className="text-sm font-black text-slate-800">{item.code} <span className="font-bold text-slate-500">· {item.name}</span></p>
          <p className="text-[11px] font-bold text-slate-400">Precio {formatCurrency(item.price)} · costo {item.cost !== undefined ? formatCurrency(item.cost) : 'igual que tienda'}</p>
        </div>
        <div className="flex gap-3 shrink-0 text-[11px] font-black">
          <button className="text-[#1a8a72] underline" onClick={() => setEdit(true)}>Editar</button>
          <button className="text-[#8c3a4b] underline" onClick={onDelete}>Quitar</button>
        </div>
      </div>
    );
  }
  return (
    <div className="px-4 py-3 space-y-2">
      <p className="text-sm font-black text-slate-800">{item.code} <span className="font-bold text-slate-500">· {item.name}</span></p>
      <div className="grid grid-cols-2 gap-2">
        <div><label className={labelCls}>Precio web</label><input inputMode="decimal" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} /></div>
        <div><label className={labelCls}>Costo</label><input inputMode="decimal" className={inputCls} value={cost} onChange={(e) => setCost(e.target.value)} placeholder="igual que tienda" /></div>
      </div>
      <div className="flex gap-3 text-[11px] font-black">
        <button className="text-[#1a8a72] underline" onClick={async () => { await onSave({ ...item, price: num(price), ...(cost.trim() ? { cost: num(cost) } : { cost: undefined }) } as WebItem); setEdit(false); }}>Guardar</button>
        <button className="text-slate-400 underline" onClick={() => setEdit(false)}>Cancelar</button>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- COSTOS
const CostsTab: React.FC<Props> = ({ webSettings, onSaveSettings }) => {
  const [perItem, setPerItem] = useState<UnitCostItem[]>(webSettings.perItemCosts || []);
  const [perOrder, setPerOrder] = useState<UnitCostItem[]>(webSettings.perOrderCosts || []);
  const [comm, setComm] = useState(String(webSettings.vendorCommissionPercent ?? 0));
  const [saved, setSaved] = useState(false);

  const list = (title: string, hint: string, items: UnitCostItem[], set: (x: UnitCostItem[]) => void) => (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{title}</p>
      <p className="text-[11px] font-bold text-slate-400">{hint}</p>
      {items.map((it) => (
        <div key={it.id} className="grid grid-cols-[1fr_110px_auto] gap-2 items-center">
          <input className={inputCls} value={it.label} placeholder="Ej. Bolsa web" onChange={(e) => set(items.map((x) => (x.id === it.id ? { ...x, label: e.target.value } : x)))} />
          <input inputMode="decimal" className={inputCls} value={it.amount === 0 ? '' : String(it.amount)} placeholder="Q" onChange={(e) => set(items.map((x) => (x.id === it.id ? { ...x, amount: num(e.target.value) } : x)))} />
          <button className="text-[#8c3a4b] font-black px-1" onClick={() => set(items.filter((x) => x.id !== it.id))}>×</button>
        </div>
      ))}
      <button className="text-xs font-black text-[#1a8a72] underline" onClick={() => set([...items, { id: generateId(), label: '', amount: 0 }])}>+ Agregar costo</button>
      <p className="text-xs font-black text-slate-600 pt-1">Total: {formatCurrency(items.reduce((a, x) => a + (x.amount || 0), 0))}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      {list('Costo por cada prenda web vendida', 'Ej. planchado, etiqueta. Se multiplica por las prendas de cada venta.', perItem, setPerItem)}
      {list('Costo por cada pedido web', 'Ej. bolsa o caja de envío. Se cuenta una vez por venta.', perOrder, setPerOrder)}
      <div className="bg-white border border-slate-200 rounded-2xl p-4">
        <label className={labelCls}>Comisión de vendedora sobre ventas web (%)</label>
        <input inputMode="decimal" className={`${inputCls} max-w-[120px]`} value={comm} onChange={(e) => setComm(e.target.value)} />
        <p className="text-[11px] font-bold text-slate-400 mt-1">Por ahora 0%. Se aplica a la ganancia neta de ventas web en Finanzas.</p>
      </div>
      <button
        onClick={async () => { await onSaveSettings({ vendorCommissionPercent: num(comm), perItemCosts: perItem.filter((x) => x.label.trim()), perOrderCosts: perOrder.filter((x) => x.label.trim()) }); setSaved(true); setTimeout(() => setSaved(false), 2000); }}
        className="bg-slate-800 hover:bg-slate-900 text-white font-black text-xs uppercase tracking-wide px-5 py-3 rounded-xl"
      >
        {saved ? '✓ Guardado' : 'Guardar costos'}
      </button>
    </div>
  );
};

// ---------------------------------------------------------------- SALDOS A FAVOR (web)
const CreditsTab: React.FC<Props> = ({ webCredits, onAdjustCredit }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [adj, setAdj] = useState('');
  const [adjNote, setAdjNote] = useState('');
  const list = [...webCredits].sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
  const total = webCredits.reduce((a, c) => a + c.balance, 0);

  const create = async () => {
    setError('');
    if (!name.trim() || !(num(amount) > 0)) { setError('Escribe el nombre y el monto a favor.'); return; }
    await onAdjustCredit({ name: name.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}), amount: num(amount), note: note.trim() || 'Depósito de más' });
    setName(''); setPhone(''); setAmount(''); setNote('');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Nuevo saldo a favor (web)</p>
        <div className="grid grid-cols-2 gap-2">
          <input className={inputCls} placeholder="Nombre de la clienta" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={inputCls} placeholder="Teléfono (opcional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <input inputMode="decimal" className={inputCls} placeholder="Monto Q" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <input className={inputCls} placeholder="Motivo (ej. depositó de más)" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {error && <p className="text-xs font-bold text-[#8c3a4b]">{error}</p>}
        <button onClick={create} className="bg-slate-800 hover:bg-slate-900 text-white font-black text-xs uppercase tracking-wide px-4 py-2.5 rounded-xl">Guardar saldo a favor</button>
        <p className="text-[10px] font-bold text-slate-400">Se usa al cobrar una venta web con "Saldo a favor". Es independiente de los saldos de la tienda.</p>
      </div>
      <p className="text-sm font-black text-[#8a6a3f]">Total en saldos a favor web: {formatCurrency(total)}</p>
      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
        {list.length === 0 && <p className="text-center text-xs font-bold text-slate-400 py-6">Aún no hay saldos a favor web.</p>}
        {list.map((c) => (
          <div key={c.id} className="px-4 py-3">
            <div className="flex justify-between items-center gap-3">
              <button className="text-left min-w-0" onClick={() => setOpenId(openId === c.id ? null : c.id)}>
                <p className="text-sm font-black text-slate-800">{c.name}</p>
                <p className="text-[10px] font-bold text-slate-400">{c.phone || 'sin teléfono'} · {openId === c.id ? 'ocultar movimientos' : 'ver movimientos'}</p>
              </button>
              <p className={`text-lg font-black ${c.balance > 0 ? 'text-[#8a6a3f]' : 'text-slate-300'}`}>{formatCurrency(c.balance)}</p>
            </div>
            {openId === c.id && (
              <div className="mt-2 space-y-2">
                <ul className="text-[11px] font-medium text-slate-500 space-y-0.5">
                  {[...(c.movements || [])].reverse().map((m) => (
                    <li key={m.id} className="flex justify-between gap-2"><span>{formatDate(m.date)} · {m.note || (m.amount >= 0 ? 'Suma' : 'Resta')}</span><span className={`font-black ${m.amount < 0 ? 'text-[#8c3a4b]' : 'text-[#1a8a72]'}`}>{m.amount < 0 ? '−' : '+'}{formatCurrency(Math.abs(m.amount))}</span></li>
                  ))}
                </ul>
                <div className="grid grid-cols-[110px_1fr_auto] gap-2 items-center">
                  <input inputMode="decimal" className={inputCls} placeholder="± Q" value={adj} onChange={(e) => setAdj(e.target.value)} />
                  <input className={inputCls} placeholder="Motivo (ej. se le devolvió)" value={adjNote} onChange={(e) => setAdjNote(e.target.value)} />
                  <button className="text-[11px] font-black text-[#1a8a72] underline" onClick={async () => {
                    const raw = adj.trim(); const n = raw.startsWith('-') || raw.startsWith('−') ? -num(raw.replace('−', '').replace('-', '')) : num(raw);
                    if (!n) return;
                    try { await onAdjustCredit({ id: c.id, name: c.name, amount: n, note: adjNote.trim() }); setAdj(''); setAdjNote(''); } catch (e) { alert('El saldo no puede quedar negativo.'); }
                  }}>Aplicar</button>
                </div>
                <p className="text-[10px] font-bold text-slate-400">Escribe un número negativo (ej. -50) para restar, por ejemplo si le devolviste el dinero.</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
