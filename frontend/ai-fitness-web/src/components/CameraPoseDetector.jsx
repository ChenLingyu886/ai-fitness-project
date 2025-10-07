import React, { useEffect, useRef, useState } from 'react';
import * as ort from 'onnxruntime-web';

const CameraPoseDetector = ({ onPoseDetected }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [session, setSession] = useState(null);

  // 加载 ONNX 模型（模型需放在 public 文件夹下，路径为 /yolov8n-pose.onnx）
  useEffect(() => {
    const loadModel = async () => {
      try {
        console.log('开始加载模型...');
        const model = await ort.InferenceSession.create('/yolov8n-pose.onnx');
        setSession(model);
        console.log('模型加载成功');
      } catch (error) {
        console.error('模型加载失败:', error);
      }
    };
    loadModel();
  }, []);

  // 初始化摄像头并启动推理流程
  useEffect(() => {
    const initCamera = async () => {
      if (navigator.mediaDevices && session) {
        try {
          console.log('请求摄像头权限...');
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 640, height: 480 }
          });
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current.play();
            console.log('摄像头初始化成功，开始推理...');
            startInference();
          };
        } catch (error) {
          console.error('摄像头访问失败:', error);
        }
      }
    };
    if (session) initCamera();
  }, [session]);

  // 模型推理主逻辑（持续从摄像头取帧、推理、后处理）
  const startInference = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const infer = async () => {
      if (!video.paused && session) {
        // 1. 绘制视频帧到画布
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

        // 2. 图像预处理（转为模型所需的张量格式）
        const tensor = preprocessImage(imageData);

        // 3. 执行模型推理
        try {
          console.log('执行模型推理...');
          const feeds = { images: tensor };
          const results = await session.run(feeds);

          // 4. 结果后处理（提取关键点、识别动作）
          const poses = postprocessResults(results, canvas.width, canvas.height);
          onPoseDetected(poses);
        } catch (error) {
          console.error('推理过程出错:', error);
        }

        requestAnimationFrame(infer);
      }
    };
    infer();
  };

  // 图像预处理：缩放、归一化、调整通道顺序
  const preprocessImage = (imageData) => {
    // 创建临时画布，将图像缩放到模型输入尺寸（640x640）
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = 640;
    tempCanvas.height = 640;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.drawImage(
      new ImageData(imageData.data, imageData.width, imageData.height),
      0, 0, imageData.width, imageData.height,
      0, 0, 640, 640
    );
    const resizedData = tempCtx.getImageData(0, 0, 640, 640);

    // 归一化：将像素值从 0-255 转为 0-1
    const data = new Float32Array(640 * 640 * 3);
    for (let i = 0; i < resizedData.data.length; i += 4) {
      // 取 RGB 通道（忽略 Alpha 通道）
      data[i / 4 * 3] = resizedData.data[i] / 255.0;
      data[i / 4 * 3 + 1] = resizedData.data[i + 1] / 255.0;
      data[i / 4 * 3 + 2] = resizedData.data[i + 2] / 255.0;
    }

    // 返回 ONNX Runtime 所需的张量：形状为 [1, 3, 640, 640]
    return new ort.Tensor('float32', data, [1, 3, 640, 640]);
  };

  // 结果后处理：解析模型输出，提取人体关键点和动作
  const postprocessResults = (results, origWidth, origHeight) => {
    const poses = [];

    // YOLOv8n-pose 输出通常在 output0 中，需根据实际模型输出调整
    if (!results.output0) {
      console.error('模型输出中未找到 output0');
      return poses;
    }

    const output = results.output0.data;
    const outputShape = results.output0.dims;
    if (outputShape.length !== 3) {
      console.error('模型输出维度不符合预期，期望 [1, 57, N]，实际为', outputShape);
      return poses;
    }

    const numDetections = outputShape[2];
    const numParamsPerDetection = outputShape[1];

    // 解析每个检测结果
    for (let i = 0; i < numDetections; i++) {
      const detOffset = i * numParamsPerDetection;
      const confidence = output[detOffset + 4];

      // 过滤低置信度检测结果
      if (confidence < 0.5) continue;

      // 提取检测框坐标（还原到原始图像尺寸）
      const x1 = output[detOffset] * origWidth;
      const y1 = output[detOffset + 1] * origHeight;
      const x2 = output[detOffset + 2] * origWidth;
      const y2 = output[detOffset + 3] * origHeight;

      // 提取 17 个人体关键点（每个点包含 x、y、置信度）
      const keypoints = [];
      const keypointLabels = [
        'nose', 'left_eye', 'right_eye', 'left_ear', 'right_ear',
        'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow',
        'left_wrist', 'right_wrist', 'left_hip', 'right_hip',
        'left_knee', 'right_knee', 'left_ankle', 'right_ankle'
      ];
      for (let j = 0; j < 17; j++) {
        const kpOffset = detOffset + 5 + j * 3;
        const x = output[kpOffset] * origWidth;
        const y = output[kpOffset + 1] * origHeight;
        const kpConf = output[kpOffset + 2];
        keypoints.push({ x, y, label: keypointLabels[j], confidence: kpConf });
      }

      // 简单识别动作（示例：根据肘部角度判断俯卧撑状态）
      let action = 'unknown';
      const leftShoulder = keypoints.find(k => k.label === 'left_shoulder');
      const leftElbow = keypoints.find(k => k.label === 'left_elbow');
      const leftWrist = keypoints.find(k => k.label === 'left_wrist');
      if (leftShoulder && leftElbow && leftWrist) {
        // 计算肘部向量夹角
        const v1 = [leftElbow.x - leftShoulder.x, leftElbow.y - leftShoulder.y];
        const v2 = [leftElbow.x - leftWrist.x, leftElbow.y - leftWrist.y];
        const dotProduct = v1[0] * v2[0] + v1[1] * v2[1];
        const mag1 = Math.sqrt(v1[0] ** 2 + v1[1] ** 2);
        const mag2 = Math.sqrt(v2[0] ** 2 + v2[1] ** 2);
        const cosAngle = dotProduct / (mag1 * mag2);
        const angle = Math.acos(cosAngle) * (180 / Math.PI);

        // 根据角度判断俯卧撑状态
        action = angle < 90 ? 'push_up_down' : 'push_up_up';
      }

      poses.push({
        bbox: { x1, y1, x2, y2 },
        keypoints,
        action,
        confidence
      });
    }

    return poses;
  };

  return (
    <div>
      <video ref={videoRef} style={{ display: 'none' }} />
      <canvas ref={canvasRef} />
    </div>
  );
};

export default CameraPoseDetector;