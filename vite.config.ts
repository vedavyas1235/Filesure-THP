import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { attachOpenRouterProxy } from './server/openrouterProxy.mjs';

function openRouterProxyPlugin() {
  return {
    name: 'openrouter-local-proxy',
    configureServer(server) {
      attachOpenRouterProxy(server, process.cwd());
    },
    configurePreviewServer(server) {
      attachOpenRouterProxy(server, process.cwd());
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), openRouterProxyPlugin()],
});
