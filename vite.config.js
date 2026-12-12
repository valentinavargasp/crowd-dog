import { defineConfig, loadEnv } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig(({ mode }) => {
  // Dirección pública del sitio, para las etiquetas og: (vista previa de links en WhatsApp, LinkedIn, X).
  // Se toma de .env.production al publicar; una variable de entorno VITE_SITE_URL tiene prioridad.
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const SITE_URL = (process.env.VITE_SITE_URL || env.VITE_SITE_URL || '').replace(/\/$/, '');

  return {
    plugins: [
      cloudflare(), // corre el Worker y las salas (Durable Objects) dentro de `npm run dev`
      {
        name: 'site-url',
        transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', SITE_URL),
      },
    ],
  };
});
