import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { InventoryItem, Lot, LotColorSettings } from '../types';
import { generateId, getActiveLotColors, getLotColorForDate, formatLotColorCode, parseLocalDateInput, isNoColorItem } from '../utils';
import { confirmDialog, infoDialog } from './ConfirmDialog';

interface InitialLoadPanelProps {
  inventory: InventoryItem[];
  lots: Lot[];
  lotColorSettings: LotColorSettings;
  onImport: (items: InventoryItem[], lots: Lot[]) => Promise<void>;
  onUndo: (importId: string) => Promise<void>;
  undoBlockedReason: (importId: string) => string | null;
}

interface Preview {
  importId: string;
  newItems: InventoryItem[];
  skippedExisting: number;
  lots: Lot[];
  units: number;
  byLot: { label: string; lines: number; units: number }[];
  errors: string[];
  warnings: string[];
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
    const k = keys.find((x) => x.trim().toLowerCase() === n.toLowerCase());
    if (k !== undefined) return row[k];
  }
  return undefined;
};

// Carga inicial desde Excel (solo admin): hoja "Catálogo" + hoja "Lotes". Muestra
// una vista previa con avisos ANTES de guardar, y la importación se puede deshacer.
export const InitialLoadPanel: React.FC<InitialLoadPanelProps> = ({ inventory, lots, lotColorSettings, onImport, onUndo, undoBlockedReason }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);

  // Importaciones anteriores (para poder deshacer la última)
  const importIds = Array.from(new Set([...lots.map((l) => l.importId), ...inventory.map((i) => i.importId)].filter(Boolean) as string[])).sort();
  const lastImportId = importIds[importIds.length - 1];

  const parse = (file: File) => {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      const wb = XLSX.read(evt.target?.result, { type: 'binary', cellDates: true });
      const findSheet = (n: string) => wb.SheetNames.find((s) => s.trim().toLowerCase().replace('á', 'a') === n);
      const catName = findSheet('catalogo');
      const lotName = findSheet('lotes');
      const errors: string[] = [];
      const warnings: string[] = [];
      if (!catName) errors.push('No encuentro la hoja "Catálogo".');
      if (!lotName) errors.push('No encuentro la hoja "Lotes".');
      if (errors.length) {
        setPreview({ importId: '', newItems: [], skippedExisting: 0, lots: [], units: 0, byLot: [], errors, warnings });
        return;
      }
      const importId = `imp_${Date.now()}`;
      const catRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[catName!]);
      const lotRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[lotName!]);

      const existingCodes = new Map(inventory.map((i) => [i.code.toUpperCase(), i]));
      const fileCodes = new Set<string>();
      const newItems: InventoryItem[] = [];
      let skippedExisting = 0;
      catRows.forEach((r, i) => {
        const code = toStr(pick(r, ['Código', 'Codigo'])).toUpperCase();
        const name = toStr(pick(r, ['Nombre']));
        const price = toNum(pick(r, ['Precio']));
        const category = toStr(pick(r, ['Categoría', 'Categoria']));
        if (!code && !name) return;
        if (!code || !name || isNaN(price) || price <= 0) { errors.push(`Catálogo, fila ${i + 2}: falta código, nombre o precio válido.`); return; }
        if (fileCodes.has(code)) { errors.push(`Catálogo: el código ${code} está repetido.`); return; }
        fileCodes.add(code);
        if (existingCodes.has(code)) { skippedExisting++; return; }
        newItems.push({ id: generateId(), code, name, basePrice: price, ...(category ? { category } : {}), importId });
      });

      const knownCodes = new Set([...fileCodes, ...existingCodes.keys()]);
      // Oferta, Pieza verano y Joyas nunca van en lotes de color
      const noColorCodes = new Set<string>([
        ...newItems.filter((i) => isNoColorItem(i)).map((i) => i.code),
        ...inventory.filter((i) => isNoColorItem(i)).map((i) => i.code),
      ]);
      const configuredColors = getActiveLotColors(lotColorSettings);
      const activeColors = configuredColors.map((c) => c.toUpperCase());
      const newLots: Lot[] = [];
      const byLotMap = new Map<string, { lines: number; units: number }>();
      lotRows.forEach((r, i) => {
        const loteRaw = toStr(pick(r, ['Lote']));
        const code = toStr(pick(r, ['Código', 'Codigo'])).toUpperCase();
        if (!loteRaw && !code) return;
        const dateStr = toDateStr(pick(r, ['Fecha de entrada', 'Fecha']));
        const qIn = toNum(pick(r, ['Cantidad recibida', 'Recibida']));
        const qNowRaw = pick(r, ['Cantidad actual', 'Actual']);
        const qNow = toStr(qNowRaw) === '' ? qIn : toNum(qNowRaw);
        const note = toStr(pick(r, ['Nota']));
        const where = `Lotes, fila ${i + 2}`;
        if (!loteRaw || !code) { errors.push(`${where}: falta lote o código.`); return; }
        if (!knownCodes.has(code)) { errors.push(`${where}: el código ${code} no está en el catálogo.`); return; }
        if (!dateStr) { errors.push(`${where}: fecha de entrada inválida.`); return; }
        if (isNaN(qIn) || qIn < 0 || isNaN(qNow) || qNow < 0) { errors.push(`${where}: cantidad inválida.`); return; }
        if (qNow > qIn) { errors.push(`${where}: la cantidad actual (${qNow}) supera a la recibida (${qIn}).`); return; }
        if (qIn === 0) return;

        const entry = parseLocalDateInput(dateStr);
        let isLegacy = loteRaw.toUpperCase() === 'ANTERIOR';
        if (!isLegacy && noColorCodes.has(code)) {
          warnings.push(`${where}: ${code} es Oferta, Pieza verano o Joya y no lleva color; se carga en el lote sin color.`);
          isLegacy = true;
        }
        let color: string | undefined;
        let label = 'ANTERIOR';
        if (!isLegacy) {
          color = loteRaw.toUpperCase();
          if (!activeColors.includes(color)) { errors.push(`${where}: el color "${loteRaw}" no está en el ciclo de colores configurado.`); return; }
          label = `${color} ${formatLotColorCode(entry.toISOString())}`;
          const expected = getLotColorForDate(entry, lotColorSettings).toUpperCase();
          if (expected !== color) warnings.push(`${where}: la fecha ${dateStr} corresponde al color ${expected} según el ciclo, pero el Excel dice ${color}. Se respeta el Excel.`);
        }
        newLots.push({
          id: generateId(),
          code,
          label,
          entryDate: entry.toISOString(),
          quantityIn: qIn,
          quantityRemaining: qNow,
          ...(note ? { note } : {}),
          ...(color ? { color: configuredColors[activeColors.indexOf(color)] } : {}),
          verificationStatus: 'confirmed',
          importId,
        });
        const cur = byLotMap.get(label) || { lines: 0, units: 0 };
        cur.lines += 1; cur.units += qNow;
        byLotMap.set(label, cur);
      });
      if (newLots.length === 0 && errors.length === 0) errors.push('El Excel no trae ninguna línea de lote con cantidad.');
      if (inventory.length > 0) warnings.push(`Ya hay ${inventory.length} prenda(s) en el catálogo. Las que tengan el mismo código se omiten (${skippedExisting} en este archivo). Si son de prueba, bórralas primero con "Reiniciar datos".`);
      if (lots.length > 0) warnings.push(`Ya hay ${lots.length} lote(s) en el sistema; los nuevos se suman a esos. Si son de prueba, bórralos primero.`);
      setPreview({
        importId, newItems, skippedExisting, lots: newLots,
        units: newLots.reduce((a, l) => a + l.quantityRemaining, 0),
        byLot: Array.from(byLotMap, ([label, v]) => ({ label, ...v })),
        errors, warnings,
      });
    };
    reader.readAsBinaryString(file);
  };

  const doImport = async () => {
    if (!preview || preview.errors.length) return;
    if (!(await confirmDialog(`Se van a crear ${preview.newItems.length} producto(s) y ${preview.lots.length} lote(s) con ${preview.units} prenda(s) en total.\n\nLa importación se puede deshacer desde esta misma pantalla.`, { title: 'Importar inventario', confirmLabel: 'Importar' }))) return;
    setBusy(true);
    try {
      await onImport(preview.newItems, preview.lots);
      setPreview(null);
      setFileName('');
      await infoDialog('Inventario importado. Revisa Inventario para confirmar que todo se ve bien.', { title: 'Listo' });
    } catch (e) {
      console.error(e);
      await infoDialog('No se pudo importar. Revisa tu conexión e intenta de nuevo (no se guardó nada completo).', { title: 'Error' });
    } finally {
      setBusy(false);
    }
  };

  const doUndo = async () => {
    if (!lastImportId) return;
    const blocked = undoBlockedReason(lastImportId);
    if (blocked) { await infoDialog(blocked, { title: 'No se puede deshacer' }); return; }
    if (!(await confirmDialog('Se borrarán los productos y lotes de la última importación.\n\nSolo hazlo si todavía no se ha empezado a vender con estos datos.', { danger: true, confirmLabel: 'Deshacer importación' }))) return;
    setBusy(true);
    try { await onUndo(lastImportId); } finally { setBusy(false); }
  };

  return (
    <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-4">
      <div>
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Carga inicial de inventario (Excel)</p>
        <p className="text-xs text-slate-500 mt-1 leading-relaxed">Sube el Excel con las hojas "Catálogo" y "Lotes". Antes de guardar verás un resumen con avisos.</p>
      </div>
      <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) parse(f); e.target.value = ''; }} />
      <button onClick={() => fileRef.current?.click()} disabled={busy} className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:bg-slate-300 text-white text-xs font-black rounded-xl uppercase tracking-wide">
        Elegir Excel
      </button>
      {fileName && <span className="ml-3 text-[11px] text-slate-500">{fileName}</span>}

      {preview && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          {preview.errors.length > 0 && (
            <div className="bg-[#8c3a4b]/10 border border-[#8c3a4b]/30 rounded-xl p-3">
              <p className="text-xs font-black text-[#8c3a4b] mb-1">Hay que corregir el Excel antes de importar ({preview.errors.length})</p>
              <ul className="text-[11px] text-[#6f2d3a] space-y-0.5 max-h-40 overflow-y-auto">{preview.errors.slice(0, 30).map((e, i) => <li key={i}>• {e}</li>)}</ul>
            </div>
          )}
          {preview.warnings.length > 0 && (
            <div className="bg-[#c9a876]/10 border border-[#c9a876]/30 rounded-xl p-3">
              <p className="text-xs font-black text-[#8a6a3f] mb-1">Avisos</p>
              <ul className="text-[11px] text-[#8a6a3f] space-y-0.5">{preview.warnings.map((w, i) => <li key={i}>• {w}</li>)}</ul>
            </div>
          )}
          {preview.errors.length === 0 && (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-slate-50 rounded-xl py-2"><p className="text-[9px] font-black text-slate-400 uppercase">Productos nuevos</p><p className="text-lg font-black text-slate-700">{preview.newItems.length}</p></div>
                <div className="bg-slate-50 rounded-xl py-2"><p className="text-[9px] font-black text-slate-400 uppercase">Lotes (líneas)</p><p className="text-lg font-black text-slate-700">{preview.lots.length}</p></div>
                <div className="bg-slate-50 rounded-xl py-2"><p className="text-[9px] font-black text-slate-400 uppercase">Prendas con stock</p><p className="text-lg font-black text-[#1a8a72]">{preview.units}</p></div>
              </div>
              <div className="space-y-1">
                {preview.byLot.map((b) => (
                  <div key={b.label} className="flex justify-between text-xs bg-slate-50 rounded-lg px-3 py-1.5">
                    <span className="font-semibold text-slate-700">{b.label}</span>
                    <span className="text-slate-500">{b.lines} línea(s) · {b.units} prenda(s)</span>
                  </div>
                ))}
              </div>
              <button onClick={doImport} disabled={busy} className="w-full py-3 bg-[#2bb297] hover:bg-[#1a8a72] disabled:bg-slate-300 text-white text-sm font-black rounded-xl uppercase tracking-wide">
                {busy ? 'Importando...' : 'Importar inventario'}
              </button>
            </>
          )}
        </div>
      )}

      {lastImportId && (
        <div className="border-t border-slate-100 pt-3">
          <button onClick={doUndo} disabled={busy} className="text-[11px] font-black text-[#8c3a4b] hover:underline uppercase">Deshacer la última importación</button>
        </div>
      )}
    </div>
  );
};
