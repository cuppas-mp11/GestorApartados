import React, { useEffect, useMemo, useRef, useState } from 'react';
import { InventoryItem } from '../types';
import { formatCurrency, isJewelry } from '../utils';

export interface PickerOption {
  inv: InventoryItem;
  stock: number;
}

interface GarmentPickerProps {
  options: PickerOption[]; // ya filtradas (solo con stock, más la elegida)
  value: string; // id de la prenda elegida
  onChange: (id: string) => void;
  placeholder?: string;
  compact?: boolean;
  hideStock?: boolean; // en la entrega de mercadería el stock actual no es lo importante
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export { isJewelry };

// Selector de prenda con buscador: se puede escribir para filtrar (por código, nombre o
// precio, varias palabras a la vez: "blusa 40") y las joyas (A#) quedan agrupadas en un
// solo renglón "Joyas" que se despliega al hacer clic. La lista se abre hacia abajo, dentro
// de la misma tarjeta (sin ventanas flotantes que se corten).
export const GarmentPicker: React.FC<GarmentPickerProps> = ({ options, value, onChange, placeholder = '-- Seleccionar --', compact, hideStock }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [jewelryOpen, setJewelryOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = options.find((o) => o.inv.id === value);

  const sorted = useMemo(
    () => [...options].sort((a, b) => a.inv.name.localeCompare(b.inv.name, 'es', { numeric: true }) || a.inv.basePrice - b.inv.basePrice),
    [options]
  );

  const tokens = norm(query.replace(/q(?=\d)/gi, '')).split(/\s+/).filter(Boolean);
  const matches = (o: PickerOption) => {
    if (tokens.length === 0) return true;
    const hay = norm(`${o.inv.code} ${o.inv.name} ${o.inv.category || ''} ${o.inv.basePrice}`);
    return tokens.every((t) => hay.includes(t));
  };

  const clothes = sorted.filter((o) => !isJewelry(o.inv) && matches(o));
  const jewelry = sorted.filter((o) => isJewelry(o.inv)).filter(matches);
  const searching = tokens.length > 0;
  const showJewelry = jewelry.length > 0 && (jewelryOpen || searching);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const pick = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery('');
    setJewelryOpen(false);
  };

  const first = clothes[0] || (showJewelry ? jewelry[0] : undefined);

  const row = (o: PickerOption) => (
    <button
      type="button"
      key={o.inv.id}
      onClick={() => pick(o.inv.id)}
      className={`w-full text-left px-3 py-2 text-sm hover:bg-[#2bb297]/10 flex justify-between gap-3 ${o.inv.id === value ? 'bg-[#2bb297]/10' : ''}`}
    >
      <span className="text-slate-700">
        <span className="text-[10px] font-black text-slate-400 mr-2">{o.inv.code}</span>
        {o.inv.name} <span className="text-[#1a8a72]">({formatCurrency(o.inv.basePrice)})</span>
      </span>
      {!hideStock && <span className="text-[11px] text-slate-400 whitespace-nowrap">Stock: {o.stock}</span>}
    </button>
  );

  return (
    <div ref={wrapRef}>
      <button
        type="button"
        onClick={() => { setOpen(!open); setTimeout(() => inputRef.current?.focus(), 0); }}
        className={`w-full flex items-center justify-between gap-2 px-3 ${compact ? 'py-2' : 'py-2.5'} border border-slate-200 rounded-lg text-sm bg-white text-left focus:ring-2 focus:ring-[#2bb297]`}
      >
        <span className={selected ? 'font-bold text-slate-800' : 'text-slate-400 font-bold'}>
          {selected ? `${selected.inv.code} - ${selected.inv.name} (${formatCurrency(selected.inv.basePrice)})${hideStock ? '' : ` · Stock: ${selected.stock}`}` : placeholder}
        </span>
        <svg className={`w-4 h-4 text-slate-400 transition ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
      </button>

      {open && (
        <div className="mt-1 border border-slate-200 rounded-lg bg-white shadow-sm overflow-hidden">
          <input
            ref={inputRef}
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); if (first) pick(first.inv.id); }
              if (e.key === 'Escape') setOpen(false);
            }}
            placeholder="Escribe para buscar: blusa, 40, vestido 65..."
            className="w-full px-3 py-2.5 text-sm border-b border-slate-100 outline-none"
          />
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-50">
            {clothes.map(row)}
            {jewelry.length > 0 && !searching && (
              <button
                type="button"
                onClick={() => setJewelryOpen(!jewelryOpen)}
                className="w-full text-left px-3 py-2 text-sm font-black text-[#8a6a3f] bg-[#c9a876]/10 hover:bg-[#c9a876]/20 flex justify-between"
              >
                <span>Joyas ({jewelry.length})</span>
                <span>{jewelryOpen ? '▲' : '▼'}</span>
              </button>
            )}
            {searching && jewelry.length > 0 && (
              <p className="px-3 py-1 text-[10px] font-black text-[#8a6a3f] bg-[#c9a876]/10 uppercase">Joyas</p>
            )}
            {showJewelry && jewelry.map(row)}
            {clothes.length === 0 && !showJewelry && (
              <p className="px-3 py-4 text-center text-sm text-slate-400">Nada coincide con esa búsqueda.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
