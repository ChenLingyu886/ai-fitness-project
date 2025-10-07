const express = require('express');
const router = express.Router();
const FitnessRecord = require('../models/FitnessRecord');

// 1. 新增健身记录（前端运动结束后调用）
router.post('/', async (req, res) => {
  try {
    const newRecord = new FitnessRecord(req.body);
    await newRecord.save();
    res.status(201).json(newRecord); // 返回创建的记录
  } catch (err) {
    res.status(400).json({ message: err.message }); // 错误处理
  }
});

// 2. 查询用户所有健身记录（前端历史记录页面调用）
router.get('/:userId', async (req, res) => {
  try {
    const records = await FitnessRecord.find({ userId: req.params.userId })
      .sort({ createdAt: -1 }); // 按创建时间倒序（最新在前）
    res.json(records);
  } catch (err) {
    res.status(500).json({ message: err.message }); // 错误处理
  }
});

module.exports = router;