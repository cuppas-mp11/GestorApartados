import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { InventoryItem, Lot, Sale, SaleItem, SalePayment, PaymentMethod, SaleStatus } from '../types';
import { generateId, formatCurrency, normalizeText, getLocalDateStr } from '../utils';
import { confirmDialog, infoDialog } from './ConfirmDialog';

type SaleDraft = Omit<Sale, 'id' | 'correlative' | 'soldByEmail' | 'status' | 'stockAllocations'>;

interface Props {
  inventory: InventoryItem[];
  lots: Lot[];
  sales: Sale[];
  onAddSale: (sale: SaleDraft) => Promise<void>;
  onUndo: (importId: string) => Promise<void>;
}

interface PreviewSale {
  key: string;
  dateStr: string;
  draft: SaleDraft;
  total: number;
  units: number;
}
interface Preview {
  importId: string;
  sales: PreviewSale[];
  errors: string[];
  warnings: string[];
  totalAmount: number;
  units: number;
}

const toStr = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());
const toNum = (v: unknown) => {
  if (typeof v === 'number') return v;
  const n = parseFloat(toStr(v).replace(/[Qq\s]/g, '').replace(',', '.'));
  return isNaN(n) ? NaN : n;
};
const toDateStr = (v: unknown): string => {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  }
  const s = toStr(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
};
const pick = (row: Record<string, unknown>, names: string[]) => {
  const keys = Object.keys(row);
  for (const n of names) {
    const k = keys.find((x) => normalizeText(x.trim()) === normalizeText(n));
    if (k !== undefined) return row[k];
  }
  return undefined;
};
const METHODS: Record<string, PaymentMethod> = {
  efectivo: 'cash', cash: 'cash', tarjeta: 'card', card: 'card',
  transferencia: 'transfer', transfer: 'transfer', deposito: 'transfer', otro: 'other', other: 'other',
};

// Carga de ventas pasadas desde Excel (solo admin). Cada fila es una prenda; las filas con el
// mismo "N° de venta" forman una sola venta. Descuenta del lote indicado, deja la venta con su
// fecha real y marcada "registrada tarde". No toca cierres ya enviados.
export const PastSalesImportPanel: React.FC<Props> = ({ inventory, lots, sales, onAddSale, onUndo }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');

  const previousImports = Object.values(
    sales.filter((s) => s.importId).reduce<Record<string, { id: string; count: number; active: number; first: string }>>((acc, s) => {
      const a = acc[s.importId!] || { id: s.importId!, count: 0, active: 0, first: s.lateEntry?.registeredAt || s.date };
      a.count++;
      if (s.status !== SaleStatus.CANCELLED) a.active++;
      acc[s.importId!] = a;
      return acc;
    }, {})
  ).sort((a, b) => b.first.localeCompare(a.first));

  const handleFile = (file: File) => {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target?.result, { type: 'binary', cellDates: true });
        const name = wb.SheetNames.find((n) => normalizeText(n) === 'ventas');
        if (!name) { setPreview({ importId: '', sales: [], errors: ['No encuentro la hoja "Ventas". Usa la plantilla tal cual.'], warnings: [], totalAmount: 0, units: 0 }); return; }
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name]);
        setPreview(build(rows));
      } catch (e) {
        console.error(e);
        setPreview({ importId: '', sales: [], errors: ['No pude leer el archivo. ¿Es el Excel de la plantilla?'], warnings: [], totalAmount: 0, units: 0 });
      }
    };
    reader.readAsBinaryString(file);
  };

  const build = (rows: Record<string, unknown>[]): Preview => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const importId = generateId();
    const today = getLocalDateStr();
    // stock restante simulado por lote, para detectar que una carga no se pase del stock
    const remaining: Record<string, number> = {};
    lots.forEach((l) => { remaining[l.id] = l.quantityRemaining; });
    const groups = new Map<string, { dateStr: string; items: SaleItem[]; method: PaymentMethod | null; customer: string; note: string; rowNums: number[] }>();

    rows.forEach((row, idx) => {
      const rowNum = idx + 2;
      const codeRaw = toStr(pick(row, ['Código de prenda', 'Codigo', 'Código']));
      const saleNo = toStr(pick(row, ['N° de venta', 'No de venta', 'Venta']));
      if (!codeRaw && !saleNo) return; // fila vacía o de ejemplo en blanco
      const err = (m: string) => errors.push(`Fila ${rowNum}: ${m}`);
      const dateStr = toDateStr(pick(row, ['Fecha']));
      if (!dateStr) return err('la fecha no se entiende (usa DD/MM/AAAA).');
      if (dateStr >= today) return err('la fecha debe ser anterior a hoy (para ventas de hoy usa "Venta nueva").');
      if (!saleNo) return err('falta el N° de venta.');
      const item = inventory.find((i) => normalizeText(i.code) === normalizeText(codeRaw));
      if (!item) return err(`el código "${codeRaw}" no existe en el inventario.`);
      const qty = toNum(pick(row, ['Cantidad']));
      if (!(qty > 0) || !Number.isInteger(qty)) return err('la cantidad debe ser un número entero mayor a 0.');
      const price = toNum(pick(row, ['Precio unitario cobrado', 'Precio unitario', 'Precio']));
      if (isNaN(price) || price < 0) return err('el precio unitario no es válido.');
      const discount = toNum(pick(row, ['Descuento extra (Q)', 'Descuento (Q)', 'Descuento'])) || 0;
      const methodRaw = normalizeText(toStr(pick(row, ['Método de pago', 'Metodo de pago', 'Pago'])));
      const method = METHODS[methodRaw];
      if (!method) return err(`método de pago "${methodRaw}" no válido (Efectivo, Tarjeta, Transferencia u Otro).`);

      const lotLabel = toStr(pick(row, ['Lote']));
      const itemLots = lots.filter((l) => normalizeText(l.code) === normalizeText(item.code));
      let lot: Lot | undefined;
      if (lotLabel) {
        lot = itemLots.find((l) => normalizeText(l.label) === normalizeText(lotLabel));
        if (!lot) return err(`el lote "${lotLabel}" no existe para ${item.code}. Lotes: ${itemLots.map((l) => l.label).join(', ') || 'ninguno'}.`);
      } else {
        const withStock = itemLots.filter((l) => remaining[l.id] >= qty);
        if (withStock.length === 1) lot = withStock[0];
        else return err(`indica el Lote de ${item.code} (hay ${itemLots.length} y no se puede adivinar).`);
      }
      if (getLocalDateStr(lot.receivedDate || lot.entryDate) > dateStr) return err(`el lote ${lot.label} entró el ${getLocalDateStr(lot.receivedDate || lot.entryDate).split('-').reverse().join('/')}, después de la fecha de esta venta.`);
      if (remaining[lot.id] < qty) return err(`el lote ${lot.label} de ${item.code} solo tiene ${remaining[lot.id]} y se piden ${qty}.`);
      remaining[lot.id] -= qty;

      const g = groups.get(saleNo) || { dateStr, items: [], method, customer: '', note: '', rowNums: [] };
      if (g.dateStr !== dateStr) return err(`la venta ${saleNo} tiene fechas distintas.`);
      if (g.method !== method) warnings.push(`Fila ${rowNum}: la venta ${saleNo} mezcla métodos de pago; se usará el de su primera fila.`);
      const cust = toStr(pick(row, ['Clienta']));
      if (cust && !g.customer) g.customer = cust;
      const note = toStr(pick(row, ['Nota']));
      if (note && !g.note) g.note = note;
      g.items.push({ id: generateId(), garmentId: item.id, name: item.name, code: item.code, quantity: qty, pricePerUnit: price, discount: Math.max(0, discount), lotId: lot.id });
      g.rowNums.push(rowNum);
      groups.set(saleNo, g);
    });

    const out: PreviewSale[] = [];
    groups.forEach((g, key) => {
      const total = g.items.reduce((a, i) => a + i.pricePerUnit * i.quantity - i.discount, 0);
      const [y, m, d] = g.dateStr.split('-').map(Number);
      const when = new Date(y, m - 1, d, 12, 0, 0).toISOString();
      const payments: SalePayment[] = [{ id: generateId(), method: g.method as PaymentMethod, amount: total }];
      out.push({
        key, dateStr: g.dateStr, total, units: g.items.reduce((a, i) => a + i.quantity, 0),
        draft: {
          date: when, items: g.items, payments, quickEntry: false,
          ...(g.customer ? { customerName: g.customer } : {}),
          ...(g.note ? { note: g.note } : {}),
          importId,
          lateEntry: { reason: 'Carga desde Excel (ventas pasadas)', registeredAt: new Date().toISOString(), registeredByEmail: '' },
        } as SaleDraft,
      });
    });
    out.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
    if (out.length === 0 && errors.length === 0) errors.push('No encontré filas con datos en la hoja "Ventas".');
    return { importId, sales: out, errors, warnings, totalAmount: out.reduce((a, s) => a + s.total, 0), units: out.reduce((a, s) => a + s.units, 0) };
  };

  const confirmImport = async () => {
    if (!preview || preview.errors.length > 0 || preview.sales.length === 0) return;
    if (!(await confirmDialog(`Se guardarán ${preview.sales.length} ventas (${formatCurrency(preview.totalAmount)}) con sus fechas reales y se descontarán ${preview.units} prendas de sus lotes. ¿Continuar?`, { confirmLabel: 'Guardar ventas' }))) return;
    setBusy(true);
    let done = 0;
    try {
      for (const s of preview.sales) {
        setProgress(`Guardando ${done + 1} de ${preview.sales.length}…`);
        await onAddSale(s.draft);
        done++;
      }
      setPreview(null); setFileName('');
      await infoDialog(`Listo: ${done} ventas guardadas.`);
    } catch (e) {
      console.error(e);
      await infoDialog(`Se guardaron ${done} de ${preview.sales.length} ventas y luego hubo un error. Para volver al inicio usa "Deshacer carga" abajo y sube el archivo de nuevo.`);
    } finally {
      setBusy(false); setProgress('');
    }
  };

  const undo = async (importId: string) => {
    if (!(await confirmDialog('Se anularán todas las ventas de esa carga y el stock volverá a sus lotes. ¿Continuar?', { danger: true, confirmLabel: 'Deshacer carga' }))) return;
    setBusy(true);
    try { await onUndo(importId); } finally { setBusy(false); }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl">
      <button onClick={() => setOpen((v) => !v)} className="w-full flex items-center justify-between p-4 text-left">
        <div>
          <p className="text-sm font-black text-slate-800">Cargar ventas pasadas desde Excel</p>
          <p className="text-[11px] font-bold text-slate-400">Solo administradora · cada venta queda en su día real, marcada "registrada tarde"</p>
        </div>
        <svg className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-slate-100 pt-3">
          <p className="text-xs text-slate-500 font-medium">
            Usa la plantilla <b>Plantilla_ventas_pasadas.xlsx</b> (hoja "Ventas"). Primero verás una vista previa; nada se guarda hasta que confirmes.
          </p>
          <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }} />
          <button disabled={busy} onClick={() => fileRef.current?.click()} className="bg-[#2bb297] hover:bg-[#1a8a72] text-white font-black text-xs uppercase tracking-wide px-4 py-2.5 rounded-xl disabled:opacity-50">
            Elegir archivo Excel
          </button>
          {fileName && <span className="ml-2 text-xs font-bold text-slate-500">{fileName}</span>}

          {preview && (
            <div className="space-y-2">
              {preview.errors.length > 0 ? (
                <div className="bg-[#8c3a4b]/5 border border-[#8c3a4b]/20 rounded-xl p-3">
                  <p className="text-xs font-black text-[#8c3a4b] mb-1">Corrige esto en el Excel y vuelve a subirlo ({preview.errors.length}):</p>
                  <ul className="text-[11px] text-[#8c3a4b] font-medium space-y-0.5 max-h-48 overflow-y-auto">
                    {preview.errors.slice(0, 60).map((e, i) => <li key={i}>• {e}</li>)}
                    {preview.errors.length > 60 && <li>…y {preview.errors.length - 60} más</li>}
                  </ul>
                </div>
              ) : (
                <div className="bg-[#2bb297]/10 border border-[#2bb297]/30 rounded-xl p-3">
                  <p className="text-xs font-black text-[#1a8a72]">{preview.sales.length} ventas · {preview.units} prendas · {formatCurrency(preview.totalAmount)}</p>
                  <div className="mt-2 max-h-56 overflow-y-auto text-[11px] font-medium text-slate-600 space-y-0.5">
                    {preview.sales.map((s) => (
                      <div key={s.key} className="flex justify-between gap-2">
                        <span>{s.dateStr.split('-').reverse().join('/')} · venta {s.key} · {s.draft.items.map((i) => `${i.quantity}× ${i.code}`).join(', ')}</span>
                        <span className="font-black">{formatCurrency(s.total)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {preview.warnings.length > 0 && (
                <ul className="text-[11px] text-[#8a6a3f] font-bold space-y-0.5">{preview.warnings.slice(0, 10).map((w, i) => <li key={i}>⚠ {w}</li>)}</ul>
              )}
              {preview.errors.length === 0 && preview.sales.length > 0 && (
                <button disabled={busy} onClick={confirmImport} className="bg-slate-800 hover:bg-slate-900 text-white font-black text-xs uppercase tracking-wide px-4 py-2.5 rounded-xl disabled:opacity-50">
                  {busy ? progress || 'Guardando…' : 'Guardar estas ventas'}
                </button>
              )}
            </div>
          )}

          {previousImports.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Cargas anteriores</p>
              {previousImports.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-xs py-1">
                  <span className="font-bold text-slate-600">{p.first.slice(0, 10).split('-').reverse().join('/')} · {p.active} de {p.count} ventas activas</span>
                  {p.active > 0 && <button disabled={busy} onClick={() => undo(p.id)} className="text-[#8c3a4b] font-black underline disabled:opacity-50">Deshacer carga</button>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
