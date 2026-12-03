import React, { useEffect } from 'react';

// Franja que solo aparece en la copia de PRUEBAS (cuando existe VITE_ENV_LABEL).
// En el sistema real no existe esa variable, así que no se ve nada.
const ENV_LABEL: string = (import.meta.env.VITE_ENV_LABEL as string | undefined)?.trim() || '';

export const EnvBanner: React.FC = () => {
  useEffect(() => {
    if (ENV_LABEL) document.title = `[${ENV_LABEL}] ${document.title}`;
  }, []);
  if (!ENV_LABEL) return null;
  return (
    <>
      <div className="w-full bg-amber-400 text-amber-950 text-center text-[11px] font-black uppercase tracking-widest py-1.5 px-3">
        {ENV_LABEL} — los datos de aquí NO son los reales de la tienda
      </div>
      <div className="fixed bottom-3 right-3 z-[60] bg-amber-400 text-amber-950 text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full shadow-lg pointer-events-none">
        {ENV_LABEL}
      </div>
    </>
  );
};
