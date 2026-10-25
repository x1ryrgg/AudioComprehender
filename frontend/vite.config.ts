import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Куда проксировать API в режиме разработки: nginx из docker compose (порт 80)
  // или Django runserver (задай VITE_PROXY_TARGET=http://localhost:8000 в frontend/.env.local)
  const target = env.VITE_PROXY_TARGET || 'http://localhost';

  return {
    plugins: [react()],
    server: {
      port: 3000,
      proxy: {
        '/api': { target, changeOrigin: true },
        '/media': { target, changeOrigin: true },
      },
    },
  };
});
