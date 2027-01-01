import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const logoPath = fileURLToPath(new URL('./public/logo.png', import.meta.url));
const hasPublicLogo = fs.existsSync(logoPath);

export default defineConfig({
  base: '/physio-clinic-demo/',
  plugins: [react()],
  define: {
    __HAS_PUBLIC_LOGO__: JSON.stringify(hasPublicLogo),
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
