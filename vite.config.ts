import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

// En el sitio de PRUEBAS (el que tiene VITE_ENV_LABEL) la app instalada lleva
// otro nombre y un ícono amarillo, para no confundirla con la real.
// Los archivos están en public-pruebas/ y reemplazan a los normales al compilar.
const iconosDePruebas = (label: string): Plugin => ({
  name: 'iconos-de-pruebas',
  apply: 'build',
  closeBundle() {
    if (!label) return;
    const from = path.resolve(__dirname, 'public-pruebas');
    const to = path.resolve(__dirname, 'dist');
    if (!fs.existsSync(from) || !fs.existsSync(to)) return;
    for (const f of fs.readdirSync(from)) fs.copyFileSync(path.join(from, f), path.join(to, f));
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return { plugins: [react(), iconosDePruebas((env.VITE_ENV_LABEL || '').trim())] };
});
