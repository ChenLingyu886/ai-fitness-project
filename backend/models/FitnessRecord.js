const mongoose = require('mongoose');

// 健身记录数据模型，适配前端传递的记录数据
const fitnessRecordSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true, // 用户标识（可后续扩展用户系统）
    trim: true
  },
  action: {
    type: String,
    required: true, // 动作类型（俯卧撑、深蹲等）
    enum: ['俯卧撑', '深蹲', '坐姿器械推胸', '坐姿划船'] // 与前端 ActionAnalyzer.js 中的动作类型对应
  },
  count: {
    type: Number,
    required: true, // 动作次数
    min: 0
  },
  calories: {
    type: Number,
    required: true, // 消耗热量
    min: 0
  },
  weight: {
    type: Number,
    required: true, // 用户体重（用于计算热量）
    min: 0
  },
  duration: {
    type: Number,
    required: true, // 运动时长（秒）
    min: 0
  },
  createdAt: {
    type: Date,
    default: Date.now // 记录创建时间（自动生成）
  }
});

// 导出模型，供路由使用
module.exports = mongoose.model('FitnessRecord', fitnessRecordSchema);