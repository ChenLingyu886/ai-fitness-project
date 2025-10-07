const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bodyParser = require('body-parser');
const recordsRoute = require('./routes/records');

const app = express();
const PORT = 5000;

// 中间件配置
app.use(cors()); // 允许所有跨域请求
app.use(bodyParser.json()); // 解析 JSON 格式请求体

// 连接 MongoDB 数据库（替换为你的 MongoDB 连接地址，本地或云数据库均可）
mongoose.connect('mongodb://localhost:27017/ai-fitness-db', {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => console.log('MongoDB 连接成功'))
.catch(err => console.error('MongoDB 连接失败:', err));

// 路由配置：健身记录相关接口
app.use('/api/records', recordsRoute);

// 启动服务器
app.listen(PORT, () => {
  console.log(`后端服务器运行在 http://localhost:${PORT}`);
});