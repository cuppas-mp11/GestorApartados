import React, { useState } from 'react';
import { UserRole } from '../types';

export type Page = 'inicio' | 'apartados' | 'paquetes' | 'compras' | 'ventas' | 'inventario' | 'clientes' | 'devoluciones' | 'web' | 'finanzas' | 'ajustes';

interface NavItem {
  id: Page;
  label: string;
  icon: React.ReactNode;
}

interface SidebarProps {
  page: Page;
  setPage: (p: Page) => void;
  role: UserRole | null;
  isOpen: boolean;
  onClose: () => void;
  badges?: Partial<Record<Page, number>>; // globito rojo con un número (ej. cierres sin revisar)
  onLogout?: () => void;
  userEmail?: string;
}

const navItems: NavItem[] = [
  {
    id: 'inicio',
    label: 'Inicio',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
      </svg>
    ),
  },
  {
    id: 'ventas',
    label: 'Ventas',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h5M5 6h14a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2z" />
      </svg>
    ),
  },
  {
    id: 'apartados',
    label: 'Apartados',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
      </svg>
    ),
  },
  {
    id: 'paquetes',
    label: 'Paquetes',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>,
  },
  {
    id: 'compras',
    label: 'Compras',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.3 2.3c-.6.6-.2 1.7.7 1.7H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
    ),
  },
  {
    id: 'inventario',
    label: 'Inventario',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
      </svg>
    ),
  },
  {
    id: 'devoluciones',
    label: 'Devoluciones',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h10a5 5 0 010 10H9M3 10l4-4M3 10l4 4" />
      </svg>
    ),
  },
  {
    id: 'clientes',
    label: 'Clientes',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 10-4-4 4 4 0 004 4zm6 0a4 4 0 10-4-4" />
      </svg>
    ),
  },
];

// Solo visible para admin — costos, gastos y rentabilidad son información
// sensible que no debe verse desde la cuenta de una empleada.
const adminNavItem: NavItem = {
  id: 'finanzas',
  label: 'Finanzas',
  icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V6m0 10v2m0-12a9 9 0 100 18 9 9 0 000-18z" />
    </svg>
  ),
};

// Solo visible para admin — ventas en línea (la vendedora no las ve).
const webNavItem: NavItem = {
  id: 'web',
  label: 'Ventas web',
  icon: (
    <svg className="w-5 h-5 text-[#8c3a4b]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0zM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
    </svg>
  ),
};

// Solo visible para admin — incluye el reinicio de datos de prueba.
const adminSettingsNavItem: NavItem = {
  id: 'ajustes',
  label: 'Ajustes',
  icon: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
};

export const Sidebar: React.FC<SidebarProps> = ({ page, setPage, role, isOpen, onClose, badges, onLogout, userEmail }) => {
  const [logoFailed, setLogoFailed] = useState(false);

  const handleNavigate = (p: Page) => {
    setPage(p);
    onClose();
  };

  return (
    <>
      {isOpen && (
        <div className="fixed inset-0 bg-black/40 z-40 lg:hidden" onClick={onClose}></div>
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-100 flex flex-col transform transition-transform duration-200 lg:translate-x-0 lg:static lg:z-auto ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 flex items-center gap-3 border-b border-slate-100">
          <div className="bg-[#2bb297] rounded-xl shadow-md shadow-[#2bb297]/30 w-11 h-11 flex items-center justify-center overflow-hidden shrink-0">
            {!logoFailed ? (
              <img src="/logo.png" alt="Logo" className="w-full h-full object-contain" onError={() => setLogoFailed(true)} />
            ) : (
              <svg className="w-6 h-6 text-black" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"></path>
              </svg>
            )}
          </div>
          <div>
            <p className="text-sm font-black text-slate-900 leading-tight">Data Vestimenta</p>
            <p className="text-[10px] text-slate-400 font-bold">Vestimenta GT</p>
          </div>
          <button onClick={onClose} className="ml-auto text-slate-400 hover:text-slate-600 lg:hidden">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {[...navItems, ...(role === 'admin' ? [webNavItem, adminNavItem, adminSettingsNavItem] : [])].map((item) => {
            const isAdminItem = item.id === 'web' || item.id === 'finanzas' || item.id === 'ajustes';
            return (
              <React.Fragment key={item.id}>
                {/* Separador: lo de abajo solo lo ve la administradora */}
                {item.id === 'web' && (
                  <div className="pt-3 pb-1 px-3">
                    <div className="border-t border-slate-200" />
                    <p className="text-[9px] font-black text-[#8c3a4b]/70 uppercase tracking-widest mt-2.5">Administradora</p>
                  </div>
                )}
                <button
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition ${
                    page === item.id
                      ? isAdminItem ? 'bg-[#8c3a4b]/10 text-[#8c3a4b]' : 'bg-[#2bb297]/10 text-[#1a8a72]'
                      : isAdminItem ? 'text-slate-500 hover:bg-[#8c3a4b]/5 hover:text-[#8c3a4b]' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'
                  }`}
                >
                  {item.icon}
                  {item.label}
                  {(badges?.[item.id] || 0) > 0 && (
                    <span className="ml-auto bg-[#8c3a4b] text-white text-[10px] font-black min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center">
                      {badges?.[item.id]}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        {onLogout && (
          <div className="p-3 border-t border-slate-100">
            {userEmail && <p className="px-3 pb-1 text-[10px] text-slate-400 font-bold truncate">{userEmail}</p>}
            <button
              onClick={() => { onClose(); onLogout(); }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              Cerrar sesión
            </button>
          </div>
        )}

      </aside>
    </>
  );
};
