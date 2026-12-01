import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Le dashboard appelle l'API d'administration sur la même origine (/webhooks/api/admin) :
// en développement, Vite relaie vers apps/webhooks ; en ligne, Netlify (ou le reverse proxy) fait de même.
// Ainsi le cookie de session reste httpOnly + SameSite=Strict et aucun jeton n'est dans le navigateur.
const serveur = process.env.WEBHOOKS_URL || 'http://localhost:3000';
// Chemin de publication : « / » (site dédié, Netlify) ou « /dashboard/ » (VPS, docker/Dockerfile.dashboard).
const base = process.env.JK_BASE || '/';

export default defineConfig({
  base,
  plugins: [react()],
  server: {
    port: 5173,
    host: '0.0.0.0',
    proxy: {
      '/webhooks': { target: serveur, changeOrigin: true, rewrite: (p) => p.replace(/^\/webhooks/, '') },
    },
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router'],
          refine: ['@refinedev/core', '@refinedev/react-router', '@tanstack/react-query'],
        },
      },
    },
  },
});
