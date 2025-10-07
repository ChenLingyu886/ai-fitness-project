import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite 核心配置，适配 React 框架与项目端口
export default defineConfig({
  plugins: [react()], // 启用 React 语法支持，确保 JSX 代码可编译
  server: {
    port: 5173, // 固定开发端口，避免与后端冲突
    open: true, // 启动时自动打开浏览器访问项目
    cors: true // 允许跨域请求，适配后端接口调用
  }
});