import React, { useMemo, useState } from 'react';
import { InventoryItem, Lot, LotColorSettings, Reservation } from '../types';
import { formatCurrency, formatDate, calculateDaysPassed, getStockForCode, getReservedForCode, getLotColorStyle, getLotStage, getStageInfo, getEffectivePriceForLot } from '../utils';

interface InventoryCatalogTableProps {
  items: InventoryItem[];
  lots: Lot[];
  reservations: Reservation[];
  lotColorSettings: LotColorSettings;
}

// Catálogo completo, siempre visible, ordenado por código, con buscador —
// para consultar rápido cuánto hay de una prenda sin tener que abrir el
// cuadro de "Gestionar Base de Datos de Prendas" (ese sigue siendo para
// agregar, editar o eliminar; esta tabla es solo de consulta).
export const InventoryCatalogTable: React.FC<InventoryCatalogTableProps> = ({ items, lots, reservations, lotColorSettings }) => {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'catalog' | 'lots'>('catalog');
  const [openLabel, setOpenLabel] = useState<string | null>(null);
  const [lotSearch, setLotSearch] = useState('');

  const stockFor = (code: string) => getStockForCode(code, lots);

  const sortedItems = useMemo(
    () => [...items].sort((a, b) => a.code.localeCompare(b.code)),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedItems;
    return sortedItems.filter(
      (i) =>
        i.code.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q) ||
        (i.category || '').toLowerCase().includes(q)
    );
  }, [sortedItems, search]);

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
    const q = lotSearch.trim().toLowerCase();
    return selectedGroup.lots
      .filter((l) => l.quantityRemaining > 0)
      .map((l) => ({ lot: l, item: items.find((i) => i.code === l.code) }))
      .filter((r) => !q || r.lot.code.toLowerCase().includes(q) || (r.item?.name || '').toLowerCase().includes(q))
      .sort((a, b) => (a.item?.name || a.lot.code).localeCompare(b.item?.name || b.lot.code, 'es', { numeric: true }) || (a.item?.basePrice || 0) - (b.item?.basePrice || 0));
  }, [selectedGroup, lotSearch, items]);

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
                      <p className="text-[11px] text-slate-400 mt-2">Entró el {formatDate(g.entryDate)} · hace {calculateDaysPassed(g.entryDate)} día(s)</p>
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
              type="text" placeholder="Buscar en este lote por código o nombre..."
              className="w-full px-3 py-2.5 mb-3 border border-slate-200 rounded-lg text-sm font-bold focus:ring-2 focus:ring-[#2bb297]"
              value={lotSearch} onChange={(e) => setLotSearch(e.target.value)}
            />
            <div className="overflow-x-auto -mx-5">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">
                    <th className="text-left px-5 py-2">Código</th>
                    <th className="text-left px-2 py-2">Nombre</th>
                    <th className="text-right px-2 py-2">Precio hoy</th>
                    <th className="text-right px-5 py-2">En este lote</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedRows.map(({ lot, item }) => (
                    <tr key={lot.id} className="border-b border-slate-50">
                      <td className="px-5 py-2.5"><span className="bg-slate-100 text-slate-500 text-[10px] font-black px-2 py-0.5 rounded border border-slate-200">{lot.code}</span></td>
                      <td className="px-2 py-2.5 text-slate-700">{item?.name || '—'}</td>
                      <td className="px-2 py-2.5 text-right text-[#1a8a72]">{item ? formatCurrency(getEffectivePriceForLot(lot, item.basePrice, lotColorSettings)) : '—'}</td>
                      <td className="px-5 py-2.5 text-right"><span className="font-black text-[#1a8a72]">{lot.quantityRemaining}</span><span className="text-slate-400"> / {lot.quantityIn}</span></td>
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
        <span className="text-[10px] font-bold text-slate-400">{filteredItems.length} de {items.length} prenda(s)</span>
      </div>

      <div className="relative mb-3">
        <svg className="w-4 h-4 text-slate-300 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
        </svg>
        <input
          type="text"
          placeholder="Buscar por código, nombre o categoría..."
          className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-lg text-sm font-bold focus:ring-2 focus:ring-[#2bb297]"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filteredItems.length === 0 ? (
        <p className="text-center text-slate-400 py-8 text-sm">
          {items.length === 0 ? 'Aún no hay prendas registradas.' : 'Ninguna prenda coincide con esa búsqueda.'}
        </p>
      ) : (
        <div className="overflow-x-auto -mx-5">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">
                <th className="text-left px-5 py-2">Código</th>
                <th className="text-left px-2 py-2">Nombre</th>
                <th className="text-left px-2 py-2 hidden sm:table-cell">Categoría</th>
                <th className="text-right px-2 py-2">Precio</th>
                <th className="text-right px-5 py-2">Disponible</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const stock = stockFor(item.code);
                const reserved = getReservedForCode(item.code, reservations);
                return (
                  <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50 transition">
                    <td className="px-5 py-2.5">
                      <span className="bg-slate-100 text-slate-500 text-[10px] font-black px-2 py-0.5 rounded border border-slate-200">{item.code}</span>
                    </td>
                    <td className="px-2 py-2.5 font-bold text-slate-700">{item.name}</td>
                    <td className="px-2 py-2.5 hidden sm:table-cell text-[10px] text-slate-400 font-bold uppercase">{item.category || '—'}</td>
                    <td className="px-2 py-2.5 text-right font-bold text-[#1a8a72]">{formatCurrency(item.basePrice)}</td>
                    <td className="px-5 py-2.5 text-right">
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
