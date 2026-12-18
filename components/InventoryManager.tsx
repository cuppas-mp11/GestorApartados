import React, { useState, useRef } from 'react';
import { confirmDialog } from './ConfirmDialog';
import { InventoryItem, Lot, Reservation, UserRole } from '../types';
import { generateId, formatCurrency, formatDate, getStockForCode, getReservedForCode, normalizeText, buildCodePrefix, buildAltCodePrefix } from '../utils';
import * as XLSX from 'xlsx';

interface InventoryManagerProps {
  items: InventoryItem[];
  lots: Lot[];
  reservations: Reservation[];
  onUpdate: (items: InventoryItem[]) => void;
  role: UserRole | null;
  onEditPrice: (item: InventoryItem, newPrice: number) => Promise<void> | void;
}

export const InventoryManager: React.FC<InventoryManagerProps> = ({ items, lots, reservations, onUpdate, role, onEditPrice }) => {
  const [listSearch, setListSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editError, setEditError] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [formError, setFormError] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stockFor = (code: string) => getStockForCode(code, lots);

  // ---- Ayudas para crear códigos ----
  // El catálogo sigue el patrón PREFIJO-PRECIO (BLU-60 = blusa de Q60) y las joyas A + número.
  const isJewelryCat = normalizeText(category.trim()).startsWith('joyeria');
  const suggestedCode = (() => {
    const key = normalizeText((name || category).trim());
    if (!key && !isJewelryCat) return '';
    if (isJewelryCat || key.startsWith('joyeria')) {
      const nums = items.map((i) => /^A(\d+)$/i.exec(i.code.trim())).filter(Boolean).map((m) => parseInt(m![1], 10)).filter((n) => n <= 1000);
      return `A${(nums.length ? Math.max(...nums) : 0) + 1}`;
    }
    // 1) Si ya hay prendas con ese mismo nombre, se usa su prefijo (así todas coinciden).
    const same = items.filter((i) => (name.trim() ? normalizeText(i.name.trim()) === key : normalizeText((i.category || '').trim()) === key) && i.code.includes('-'));
    const counts: Record<string, number> = {};
    same.forEach((i) => { const pf = i.code.split('-')[0].toUpperCase(); counts[pf] = (counts[pf] || 0) + 1; });
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    // 2) Si es un nombre nuevo: 3 letras por palabra (BLU, BLUDEP); si ese prefijo ya es de otra prenda, se prueba la alternativa.
    const usedByOther = (pf: string) => items.some((i) => i.code.includes('-') && i.code.split('-')[0].toUpperCase() === pf && normalizeText(i.name.trim()) !== key);
    let prefix = best || buildCodePrefix(name || category);
    if (!best && prefix && usedByOther(prefix)) {
      const alt = buildAltCodePrefix(name || category);
      prefix = alt && !usedByOther(alt) ? alt : '';
    }
    if (!prefix) return '';
    const pr = parseFloat(price);
    return pr > 0 ? `${prefix}-${Number.isInteger(pr) ? pr : pr}` : `${prefix}-`;
  })();
  // El código se arma solo (3 letras del nombre + precio, o A + número en joyas). Si la administradora
  // lo escribe a mano, se respeta lo que escribió.
  const codeVal = code !== '' ? code : suggestedCode;
  const codeIncomplete = codeVal.endsWith('-');
  const existing = codeVal ? items.find((i) => normalizeText(i.code.trim()) === normalizeText(codeVal.trim())) : undefined;
  const categoryOptions = Array.from(new Set(items.map((i) => (i.category || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es'));

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = parseFloat(price);

    // Validación: precio debe ser un número válido mayor a 0
    const finalName = name.trim() || (isJewelryCat ? codeVal.trim().toUpperCase() : '');
    if (!finalName || !codeVal || codeIncomplete || isNaN(parsedPrice) || parsedPrice <= 0) {
      setFormError('Revisa los datos: el precio debe ser un número mayor a 0.');
      return;
    }
    if (items.some((i) => normalizeText(i.code.trim()) === normalizeText(codeVal.trim()))) {
      setFormError(`El código ${codeVal.trim().toUpperCase()} ya existe en el catálogo.`);
      return;
    }
    setFormError('');

    const newItem: InventoryItem = {
      id: generateId(),
      name: finalName,
      code: codeVal.trim().toUpperCase(),
      category: category.trim(),
      basePrice: parsedPrice
    };

    onUpdate([...items, newItem]);
    setName('');
    setCode('');
    setCategory('');
    setPrice('');
  };

  const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const bstr = evt.target?.result;
      const wb = XLSX.read(bstr, { type: 'binary' });
      const wsname = wb.SheetNames[0];
      const ws = wb.Sheets[wsname];
      const data = XLSX.utils.sheet_to_json(ws) as any[];

      const newItems: InventoryItem[] = data
        .map((row: any) => {
          const rawPrice = row.Precio ?? row.price ?? row.costo;
          const parsedPrice = parseFloat(rawPrice);
          return {
            id: generateId(),
            name: row.Nombre || row.name || row.item || 'S/N',
            code: (row.Código || row.code || row.id || generateId().substring(0, 4)).toString().toUpperCase(),
            category: (row.Categoría || row.categoria || row.category || '').toString().trim(),
            basePrice: parsedPrice
          };
        })
        // Filtra filas sin nombre válido o con precio inválido (evita romper cálculos por NaN)
        .filter(item => item.name !== 'S/N' && !isNaN(item.basePrice) && item.basePrice > 0);

      // Omite códigos que ya existen (en el catálogo o repetidos dentro del mismo Excel).
      const seen = new Set(items.map((i) => normalizeText(i.code.trim())));
      const fresh = newItems.filter((i) => { const k = normalizeText(i.code.trim()); if (seen.has(k)) return false; seen.add(k); return true; });
      const dupes = newItems.length - fresh.length;
      newItems.length = 0; newItems.push(...fresh);
      const skipped = data.length - newItems.length - dupes;

      if (newItems.length > 0) {
        onUpdate([...items, ...newItems]);
      }
      if (skipped > 0 || dupes > 0) {
        alert(`Se importaron ${newItems.length} prendas.${dupes > 0 ? ` ${dupes} se omitieron porque su código ya existía.` : ''}${skipped > 0 ? ` ${skipped} fila(s) se omitieron por datos inválidos (nombre o precio faltante/incorrecto).` : ''}`);
      } else if (newItems.length > 0) {
        alert(`Se han importado ${newItems.length} prendas exitosamente.`);
      } else {
        alert('No se importó ninguna prenda. Revisa que el Excel tenga columnas de Nombre, Código y Precio.');
      }
    };
    reader.readAsBinaryString(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const savePrice = async (item: InventoryItem) => {
    const p = parseFloat(editPrice);
    if (isNaN(p) || p <= 0) { setEditError('Escribe un precio mayor a 0.'); return; }
    if (Math.abs(p - item.basePrice) < 0.005) { setEditingId(null); return; }
    await onEditPrice(item, p);
    setEditingId(null);
    setEditError('');
  };

  const remove = async (id: string, name: string) => {
    if (!(await confirmDialog(`¿Eliminar "${name}" del catálogo? Esto no afecta el stock ya vendido, pero no podrás registrarle más entregas ni ventas.`, { danger: true, confirmLabel: 'Eliminar' }))) return;
    onUpdate(items.filter(i => i.id !== id));
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="w-full mb-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium py-2 rounded-lg transition text-sm flex items-center justify-center gap-2 border border-slate-300"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
        </svg>
        Gestionar Base de Datos de Prendas
      </button>
    );
  }

  return (
    <div
        className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
        onMouseDown={(e) => { if (e.target === e.currentTarget) { setIsOpen(false); } }}
      >
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden flex flex-col">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h2 className="text-xl font-bold text-slate-800">Catálogo de Prendas</h2>
          <div className="flex gap-2">
            <input
              type="file"
              accept=".xlsx, .xls, .csv"
              className="hidden"
              ref={fileInputRef}
              onChange={handleExcelUpload}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="bg-[#1a8a72] text-white px-4 py-1.5 rounded-lg text-xs font-bold hover:bg-[#1a8a72] transition flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              Importar Excel
            </button>
            <button onClick={() => setIsOpen(false)} className="text-slate-400 hover:text-slate-600">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          <form onSubmit={handleAdd} className="space-y-4 mb-6 bg-[#2bb297]/5 p-4 rounded-xl border border-[#2bb297]/10">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
               <div>
                <label className="block text-[10px] font-bold text-[#2bb297] uppercase mb-1">Código {code === '' && <span className="normal-case text-slate-400 font-bold">(automático)</span>}</label>
                <input
                  type="text"
                  placeholder="Se crea solo: BLU-65"
                  className={`w-full px-3 py-2 border rounded-lg text-sm font-black ${existing ? 'border-[#8c3a4b]' : ''} ${code === '' ? 'bg-slate-50 text-slate-600' : ''}`}
                  value={codeVal}
                  onChange={e => setCode(e.target.value)}
                />
                {code !== '' && (
                  <button type="button" className="mt-1 text-[11px] font-black text-[#1a8a72] underline" onClick={() => setCode('')}>Volver al código automático</button>
                )}
                {existing && (
                  <p className="mt-1 text-[11px] font-bold text-[#8c3a4b]">Ya existe: {existing.code} · {existing.name} · {formatCurrency(existing.basePrice)}</p>
                )}
                {!existing && codeIncomplete && (
                  <p className="mt-1 text-[11px] font-bold text-slate-400">Escribe el precio para completar el código.</p>
                )}
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#2bb297] uppercase mb-1">Nombre de la prenda</label>
                <input
                  type="text"
                  placeholder="Ej. Blusa"
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                  value={name}
                  onChange={e => setName(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[#2bb297] uppercase mb-1">Categoría (opcional)</label>
              <input
                type="text"
                placeholder="Ej. Blusa"
                list="inv-categories"
                className="w-full px-3 py-2 border rounded-lg text-sm"
                value={category}
                onChange={e => setCategory(e.target.value)}
                onBlur={() => { if (!name.trim() && category.trim() && !isJewelryCat) setName(category.trim()); }}
              />
              <datalist id="inv-categories">{categoryOptions.map((c) => <option key={c} value={c} />)}</datalist>
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="block text-[10px] font-bold text-[#2bb297] uppercase mb-1">Precio Unitario (Q)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="0.00"
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                  value={price}
                  onChange={e => setPrice(e.target.value)}
                  required
                />
              </div>
              <button className="self-end bg-[#2bb297] text-white rounded-lg px-6 py-2 text-sm font-bold hover:bg-[#1a8a72] transition">
                Añadir Prenda
              </button>
            </div>
            {formError && <p className="text-[11px] text-[#8c3a4b] font-bold">{formError}</p>}
          </form>

          <input
            type="text" placeholder="Buscar prenda por código, nombre o categoría..."
            className="w-full px-3 py-2.5 mb-3 border border-slate-200 rounded-lg text-sm"
            value={listSearch} onChange={(e) => setListSearch(e.target.value)}
          />
          <div className="space-y-2">
            {items.length === 0 ? (
              <p className="text-center text-slate-400 py-8">No hay prendas registradas en la base de datos.</p>
            ) : (
              [...items]
                .sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true }))
                .filter((i) => {
                  const q = normalizeText(listSearch.trim());
                  return !q || normalizeText(i.code).includes(q) || normalizeText(i.name).includes(q) || normalizeText(i.category || '').includes(q);
                })
                .map(item => (
                <div key={item.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-slate-50 transition-colors">
                  <div className="flex gap-4 items-center">
                    <span className="bg-slate-100 text-slate-500 text-[10px] font-black px-2 py-0.5 rounded border border-slate-200">{item.code}</span>
                    <div>
                      <span className="font-semibold text-slate-700">{item.name}</span>
                      {item.category && <span className="ml-2 text-[9px] text-slate-400 font-bold uppercase">{item.category}</span>}
                      {editingId === item.id ? (
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-slate-400">Q</span>
                          <input
                            type="number" step="any" min="0" autoFocus
                            className="w-24 px-2 py-1 border border-[#2bb297]/40 rounded-lg text-sm font-black text-center"
                            value={editPrice}
                            onChange={(e) => { setEditPrice(e.target.value); setEditError(''); }}
                            onKeyDown={(e) => { if (e.key === 'Enter') savePrice(item); if (e.key === 'Escape') setEditingId(null); }}
                          />
                          <button onClick={() => savePrice(item)} className="text-[10px] font-black text-white bg-[#2bb297] px-2.5 py-1 rounded-lg uppercase">Guardar</button>
                          <button onClick={() => setEditingId(null)} className="text-[10px] font-black text-slate-500 uppercase">Cancelar</button>
                          {editError && <span className="text-[10px] text-[#8c3a4b] font-bold">{editError}</span>}
                        </div>
                      ) : (
                      <p className="text-xs text-[#2bb297] font-bold">
                        {formatCurrency(item.basePrice)}
                        <span className="text-slate-400 font-medium"> · Disponible: {stockFor(item.code)}</span>
                        {getReservedForCode(item.code, reservations) > 0 && (
                          <span className="text-[#c9a876] font-bold"> · {getReservedForCode(item.code, reservations)} apartada(s)</span>
                        )}
                        {role === 'admin' && (
                          <button onClick={() => { setEditingId(item.id); setEditPrice(String(item.basePrice)); setEditError(''); }} className="ml-2 text-[10px] font-black text-[#8a6a3f] hover:underline uppercase">✎ Cambiar precio</button>
                        )}
                      </p>
                      )}
                      {item.previousPrice !== undefined && editingId !== item.id && (
                        <p className="text-[9px] text-slate-400">Antes: {formatCurrency(item.previousPrice)}{item.priceChangedAt ? ` · cambiado el ${formatDate(item.priceChangedAt)}` : ''}</p>
                      )}
                    </div>
                  </div>
                  <button onClick={() => remove(item.id, item.name)} className="text-[#8c3a4b]/60 hover:text-[#8c3a4b] p-2 rounded-full hover:bg-[#8c3a4b]/10 transition">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="p-4 border-t bg-slate-50 flex justify-end">
          <button
            onClick={() => setIsOpen(false)}
            className="px-6 py-2 bg-slate-800 text-white rounded-lg font-bold"
          >
            Finalizar
          </button>
        </div>
      </div>
    </div>
  );
};
