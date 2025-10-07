import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx'; // 引入主页面组件
import './App.css'; // 引入全局样式

// 渲染 React 根组件到 HTML 的 #root 节点
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);