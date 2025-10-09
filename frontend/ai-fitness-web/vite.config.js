import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
    cors: true
  },
  build: {
    rollupOptions: {
      input: {
        // 显式指定 index.html 路径（相对于 vite.config.js 的路径）
        main: './index.html',
      },
    },
  },
});