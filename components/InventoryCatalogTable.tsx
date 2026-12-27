import React, { useMemo, useState } from 'react';
import { InventoryItem, Lot, LotColorSettings, Reservation } from '../types';
import { formatCurrency, formatDate, calculateDaysPassed, getStockForCode, getReservedForCode, getLotColorStyle, getLotStage, getStageInfo, getEffectivePriceForLot, normalizeText, isJewelry } from '../utils';

interface InventoryCatalogTableProps {
  items: InventoryItem[];
  lots: Lot[];
  reservations: Reservation[];
  lotColorSettings: LotColorSettings;
}

type SortDir = 'asc' | 'desc';
interface SortState { key: string; dir: SortDir }

// Orden "natural": A2 va antes que A10, y las mayúsculas/tildes no cambian el orden.
const naturalCompare = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' });

// Si lo escrito es un número (40, 40.00, Q40, q 40), devuelve ese número; si no, null.
const parsePriceQuery = (q: string): number | null => {
  const t = q.trim().toLowerCase().replace(/^q\.?\s*/, '').replace(/,/g, '.');
  return /^\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null;
};
const samePrice = (a: number, b: number) => Math.abs(a - b) < 0.005;

// Clic: de menor a mayor → de mayor a menor → vuelve al orden normal.
const nextSort = (cur: SortState | null, key: string): SortState | null =>
  !cur || cur.key !== key ? { key, dir: 'asc' } : cur.dir === 'asc' ? { key, dir: 'desc' } : null;

const SortTh: React.FC<{
  label: string; k: string; sort: SortState | null; onSort: (k: string) => void;
  align?: 'left' | 'right'; className?: string; short?: string;
}> = ({ label, k, sort, onSort, align = 'left', className = '', short }) => {
  const active = sort?.key === k;
  return (
    <th className={`${align === 'right' ? 'text-right' : 'text-left'} ${className}`} aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className={`inline-flex items-center gap-0.5 sm:gap-1 uppercase tracking-wide sm:tracking-widest font-black hover:text-slate-600 transition ${active ? 'text-[#1a8a72]' : ''}`}
        title="Pulsa para ordenar"
      >
        {short ? (<><span className="sm:hidden">{short}</span><span className="hidden sm:inline">{label}</span></>) : label}
        <span className={`text-[8px] leading-none ${active ? '' : 'opacity-40'}`}>{active ? (sort!.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
      </button>
    </th>
  );
};

// Catálogo completo, siempre visible, ordenado por código, con buscador —
// para consultar rápido cuánto hay de una prenda sin tener que abrir el
// cuadro de "Gestionar Base de Datos de Prendas" (ese sigue siendo para
// agregar, editar o eliminar; esta tabla es solo de consulta).
export const InventoryCatalogTable: React.FC<InventoryCatalogTableProps> = ({ items, lots, reservations, lotColorSettings }) => {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'catalog' | 'lots'>('catalog');
  const [openLabel, setOpenLabel] = useState<string | null>(null);
  const [lotSearch, setLotSearch] = useState('');
  const [sort, setSort] = useState<SortState | null>(null);
  const [lotSort, setLotSort] = useState<SortState | null>(null);

  const stockFor = (code: string) => getStockForCode(code, lots);

  // Orden normal: por código en orden natural (A1, A2, ... A10, A100).
  const sortedItems = useMemo(
    () => [...items].sort((a, b) => naturalCompare(a.code, b.code)),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = normalizeText(search.trim());
    const priceQ = parsePriceQuery(search);
    let list = sortedItems;
    if (q) {
      list = list.filter(
        (i) =>
          normalizeText(i.code).includes(q) ||
          normalizeText(i.name).includes(q) ||
          normalizeText(i.category || '').includes(q) ||
          (priceQ !== null && samePrice(i.basePrice, priceQ))
      );
    }
    let out = list;
    if (sort) {
      const sign = sort.dir === 'asc' ? 1 : -1;
      const value = (i: InventoryItem): string | number =>
        sort.key === 'name' ? i.name : sort.key === 'category' ? (i.category || '') : sort.key === 'price' ? i.basePrice : sort.key === 'stock' ? getStockForCode(i.code, lots) : i.code;
      // sort estable: lo que empata conserva el orden por código
      out = [...list].sort((a, b) => {
        const va = value(a), vb = value(b);
        const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : naturalCompare(String(va), String(vb));
        return c * sign;
      });
    }
    // Joyas siempre al final del listado (aparecen igual si se busca su código).
    return [...out.filter((i) => !isJewelry(i)), ...out.filter((i) => isJewelry(i))];
  }, [sortedItems, search, sort, lots]);

  // Lotes vigentes: los que todavía tienen prendas. Se agrupan por etiqueta ("ROSADO 23/10").
  const lotGroups = useMemo(() => {
    const map = new Map<string, { label: string; entryDate: string; color?: string; lots: Lot[]; remaining: number; received: number }>();
    for (const l of lots) {
      const g = map.get(l.label) || { label: l.label, entryDate: l.entryDate, color: l.color, lots: [], remaining: 0, received: 0 };
      g.lots.push(l);
      g.remaining += l.quantityRemaining;
      g.received += l.quantityIn;
      map.set(l.label, g);
    }
    return Array.from(map.values())
      .filter((g) => g.remaining > 0)
      .sort((a, b) => new Date(b.entryDate).getTime() - new Date(a.entryDate).getTime());
  }, [lots]);

  const selectedGroup = lotGroups.find((g) => g.label === openLabel) || null;
  const selectedRows = useMemo(() => {
    if (!selectedGroup) return [];
    const q = normalizeText(lotSearch.trim());
    const priceQ = parsePriceQuery(lotSearch);
    const rows = selectedGroup.lots
      .filter((l) => l.quantityRemaining > 0)
      .map((l) => ({ lot: l, item: items.find((i) => i.code === l.code) }))
      .map((r) => ({ ...r, today: r.item ? getEffectivePriceForLot(r.lot, r.item.basePrice, lotColorSettings) : 0 }))
      .filter((r) => !q || normalizeText(r.lot.code).includes(q) || normalizeText(r.item?.name || '').includes(q) ||
        (priceQ !== null && !!r.item && (samePrice(r.today, priceQ) || samePrice(r.item.basePrice, priceQ))));
    const byName = (a: typeof rows[number], b: typeof rows[number]) =>
      naturalCompare(a.item?.name || a.lot.code, b.item?.name || b.lot.code) || (a.item?.basePrice || 0) - (b.item?.basePrice || 0);
    if (!lotSort) return rows.sort(byName);
    const sign = lotSort.dir === 'asc' ? 1 : -1;
    const value = (r: typeof rows[number]): string | number =>
      lotSort.key === 'name' ? (r.item?.name || '') : lotSort.key === 'price' ? r.today : lotSort.key === 'qty' ? r.lot.quantityRemaining : r.lot.code;
    return rows.sort((a, b) => {
      const va = value(a), vb = value(b);
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : naturalCompare(String(va), String(vb));
      return c * sign || byName(a, b);
    });
  }, [selectedGroup, lotSearch, items, lotSort, lotColorSettings]);

  const tabBtn = (id: 'catalog' | 'lots', label: string) => (
    <button
      onClick={() => setTab(id)}
      className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wide transition ${tab === id ? 'bg-white text-[#1a8a72] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
    >
      {label}
    </button>
  );

  const tabs = (
    <div className="inline-flex bg-slate-100 rounded-xl p-1 mb-4 gap-1">
      {tabBtn('catalog', 'Catálogo completo')}
      {tabBtn('lots', 'Buscar por lote')}
    </div>
  );

  if (tab === 'lots') {
    return (
      <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
        {tabs}
        {!selectedGroup ? (
          <>
            <div className="flex items-center justify-between mb-3">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Lotes vigentes</p>
              <span className="text-[10px] font-bold text-slate-400">{lotGroups.length} lote(s) con stock</span>
            </div>
            {lotGroups.length === 0 ? (
              <p className="text-center text-slate-400 py-8 text-sm">No hay lotes con prendas disponibles.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {lotGroups.map((g) => {
                  const c = getLotColorStyle(g.color);
                  const stage = g.color ? getStageInfo(getLotStage(g.entryDate, lotColorSettings), lotColorSettings) : null;
                  return (
                    <button
                      key={g.label}
                      onClick={() => { setOpenLabel(g.label); setLotSearch(''); }}
                      className="text-left rounded-xl border border-slate-200 hover:border-[#2bb297]/50 hover:shadow-md transition p-3"
                    >
                      <span className="inline-block text-xs font-black px-3 py-1 rounded-full" style={{ background: c.bg, color: c.text }}>{g.label}</span>
                      <p className="text-[11px] text-slate-400 mt-2">{calculateDaysPassed(g.entryDate) < 0 ? <>Se exhibe desde el {formatDate(g.entryDate)}</> : <>Entró el {formatDate(g.entryDate)} · hace {calculateDaysPassed(g.entryDate)} día(s)</>}</p>
                      {stage && <p className="text-[11px] text-slate-500">{stage.label}</p>}
                      <p className="text-sm mt-1.5"><span className="font-black text-[#1a8a72]">{g.remaining}</span> <span className="text-slate-400">de {g.received} prendas</span></p>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <>
            <button onClick={() => setOpenLabel(null)} className="text-[10px] font-black text-[#2bb297] hover:text-[#1a8a72] uppercase mb-3">← Todos los lotes</button>
            <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
              <span className="text-sm font-black px-4 py-1.5 rounded-full" style={{ background: getLotColorStyle(selectedGroup.color).bg, color: getLotColorStyle(selectedGroup.color).text }}>{selectedGroup.label}</span>
              <span className="text-[11px] text-slate-500">{selectedGroup.remaining} de {selectedGroup.received} prendas · {selectedRows.length} producto(s)</span>
            </div>
            <input
              type="text" placeholder="Buscar en este lote por código, nombre o precio (ej. 40)..."
              className="w-full px-3 py-2.5 mb-3 border border-slate-200 rounded-lg text-sm font-bold focus:ring-2 focus:ring-[#2bb297]"
              value={lotSearch} onChange={(e) => setLotSearch(e.target.value)}
            />
            <div className="overflow-x-auto -mx-5">
              <table className="w-full text-sm table-fixed sm:table-auto">
                <thead>
                  <tr className="text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">
                    <SortTh label="Código" k="code" sort={lotSort} onSort={(k) => setLotSort((c) => nextSort(c, k))} className="pl-3 pr-1 sm:px-5 py-2 w-[27%] sm:w-auto" />
                    <SortTh label="Nombre" k="name" sort={lotSort} onSort={(k) => setLotSort((c) => nextSort(c, k))} className="px-1 sm:px-2 py-2 w-[33%] sm:w-auto" />
                    <SortTh label="Precio hoy" short="Precio" k="price" align="right" sort={lotSort} onSort={(k) => setLotSort((c) => nextSort(c, k))} className="px-1 sm:px-2 py-2 w-[20%] sm:w-auto" />
                    <SortTh label="En este lote" short="Lote" k="qty" align="right" sort={lotSort} onSort={(k) => setLotSort((c) => nextSort(c, k))} className="pl-1 pr-3 sm:px-5 py-2 w-[20%] sm:w-auto" />
                  </tr>
                </thead>
                <tbody>
                  {selectedRows.map(({ lot, item }) => (
                    <tr key={lot.id} className="border-b border-slate-50">
                      <td className="pl-3 pr-1 sm:px-5 py-2.5 align-top"><span className="inline-block max-w-full break-all bg-slate-100 text-slate-500 text-[9px] sm:text-[10px] font-black px-1.5 sm:px-2 py-0.5 rounded border border-slate-200">{lot.code}</span></td>
                      <td className="px-1 sm:px-2 py-2.5 text-slate-700 text-xs sm:text-sm break-words">{item?.name || '—'}</td>
                      <td className="px-1 sm:px-2 py-2.5 text-right text-[#1a8a72] text-xs sm:text-sm">{item ? formatCurrency(getEffectivePriceForLot(lot, item.basePrice, lotColorSettings)) : '—'}</td>
                      <td className="pl-1 pr-3 sm:px-5 py-2.5 text-right text-xs sm:text-sm"><span className="font-black text-[#1a8a72]">{lot.quantityRemaining}</span><span className="text-slate-400"> / {lot.quantityIn}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {selectedRows.length === 0 && <p className="text-center text-slate-400 py-6 text-sm">Nada coincide con esa búsqueda.</p>}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
      {tabs}
      <div className="flex items-center justify-between mb-3">
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Catálogo completo</p>
        <span className="text-xs font-bold text-slate-400"><span className="font-black text-slate-800 text-sm">{filteredItems.length}</span> de {items.length} prenda(s)</span>
      </div>

      <div className="relative mb-3">
        <svg className="w-4 h-4 text-slate-300 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
        </svg>
        <input
          type="text"
          placeholder="Buscar código, nombre o precio..."
          className="w-full pl-9 pr-10 py-2.5 border border-slate-200 rounded-lg text-sm font-bold focus:ring-2 focus:ring-[#2bb297]"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button type="button" aria-label="Borrar búsqueda" onClick={() => setSearch('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        )}
      </div>

      {filteredItems.length === 0 ? (
        <p className="text-center text-slate-400 py-8 text-sm">
          {items.length === 0 ? 'Aún no hay prendas registradas.' : 'Ninguna prenda coincide con esa búsqueda.'}
        </p>
      ) : (
        <div className="overflow-x-auto -mx-5">
          <table className="w-full text-sm table-fixed sm:table-auto">
            <thead>
              <tr className="text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">
                <SortTh label="Código" k="code" sort={sort} onSort={(k) => setSort((c) => nextSort(c, k))} className="pl-3 pr-1 sm:px-5 py-2 w-[27%] sm:w-auto" />
                <SortTh label="Nombre" k="name" sort={sort} onSort={(k) => setSort((c) => nextSort(c, k))} className="px-1 sm:px-2 py-2 w-[31%] sm:w-auto" />
                <SortTh label="Categoría" k="category" sort={sort} onSort={(k) => setSort((c) => nextSort(c, k))} className="px-2 py-2 hidden sm:table-cell" />
                <SortTh label="Precio" k="price" align="right" sort={sort} onSort={(k) => setSort((c) => nextSort(c, k))} className="px-1 sm:px-2 py-2 w-[21%] sm:w-auto" />
                <SortTh label="Disponible" short="Disp." k="stock" align="right" sort={sort} onSort={(k) => setSort((c) => nextSort(c, k))} className="pl-1 pr-3 sm:px-5 py-2 w-[21%] sm:w-auto" />
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const stock = stockFor(item.code);
                const reserved = getReservedForCode(item.code, reservations);
                return (
                  <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50 transition">
                    <td className="pl-3 pr-1 sm:px-5 py-2.5 align-top">
                      <span className="inline-block max-w-full break-all bg-slate-100 text-slate-500 text-[9px] sm:text-[10px] font-black px-1.5 sm:px-2 py-0.5 rounded border border-slate-200">{item.code}</span>
                    </td>
                    <td className="px-1 sm:px-2 py-2.5 font-bold text-slate-700 text-xs sm:text-sm break-words">{item.name}</td>
                    <td className="px-2 py-2.5 hidden sm:table-cell text-[10px] text-slate-400 font-bold uppercase">{item.category || '—'}</td>
                    <td className="px-1 sm:px-2 py-2.5 text-right font-bold text-[#1a8a72] text-xs sm:text-sm">{formatCurrency(item.basePrice)}</td>
                    <td className="pl-1 pr-3 sm:px-5 py-2.5 text-right">
                      <span className={`font-black ${stock > 0 ? 'text-[#1a8a72]' : 'text-slate-300'}`}>{stock}</span>
                      {reserved > 0 && (
                        <span className="block text-[9px] text-[#c9a876] font-bold">{reserved} apartada(s)</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
