// src/App.jsx
import React from 'react';
import CameraPoseDetector from './components/CameraPoseDetector'; // 导入摄像头与模型推理组件
import { initActionAnalyzer } from './utils/ActionAnalyzer'; // 导入动作分析工具初始化函数
import './App.css';

// 主页面组件
function App() {
  // 初始化动作分析器（在组件挂载时执行）
  React.useEffect(() => {
    initActionAnalyzer();
  }, []);

  return (
    <div className="app">
      <h1>AI 健身动作识别与热量计算</h1>

      <div className="app-content">
        {/* 摄像头与姿势检测组件 */}
        <div className="camera-container">
          <CameraPoseDetector />
        </div>

        {/* 统计信息面板 */}
        <div className="stats-panel">
          <h2>运动数据</h2>
          <div className="stat-item">
            <span>当前动作：</span>
            <span id="current-action">未检测</span>
          </div>
          <div className="stat-item">
            <span>完成次数：</span>
            <span id="action-count">0</span>
          </div>
          <div className="stat-item">
            <span>消耗热量：</span>
            <span id="calories-burned">0.0 千卡</span>
          </div>
          <div className="stat-item">
            <span>运动时长：</span>
            <span id="exercise-duration">00:00</span>
          </div>

          {/* 体重输入（用于热量计算） */}
          <div className="weight-input">
            <label htmlFor="user-weight">体重(kg)：</label>
            <input
              type="number"
              id="user-weight"
              min="30"
              max="200"
              defaultValue="60"
              placeholder="输入体重"
            />
          </div>

          {/* 保存记录按钮 */}
          <button id="save-record" className="save-btn">
            保存训练记录
          </button>
        </div>
      </div>
    </div>
  );
}

// 关键：默认导出 App 组件，解决 import 错误
export default App;