import React, { useEffect, useRef, useState } from 'react';
import * as ort from 'onnxruntime-web';

const CameraPoseDetector = ({ onPoseDetected }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [session, setSession] = useState(null);

  // 1. 自定义关键点标签（16个，与你的标注完全一致）
  const CUSTOM_KEYPOINT_LABELS = [
    'left_hand', 'right_hand',
    'left_elbow', 'right_elbow',
    'left_shoulder', 'right_shoulder',
    'left_hip', 'right_hip',
    'left_knee', 'right_knee',
    'left_ankle', 'right_ankle',
    'left_heel', 'right_heel',
    'left_foot-index', 'right_foot-index'
  ];

  // 2. 新增：动作完整性判断阈值（可根据你的标注数据微调）
  const COMPLETION_THRESHOLDS = {
    pushup: 0.8,        // 俯卧撑完成度≥80% → pushup_complete
    seated_row: 0.7,    // 坐姿划船完成度≥70% → seated_row_complete
    seated_shoulder_press: 0.7, // 坐姿肩推完成度≥70% → seated_shoulder_press_complete
    squat: 0.75         // 深蹲完成度≥75% → squat_complete
  };

  // 加载 ONNX 模型（保持原逻辑）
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

  // 初始化摄像头（保持原逻辑）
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

  // 模型推理主逻辑（保持原逻辑）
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

        // 2. 图像预处理（保持原逻辑）
        const tensor = preprocessImage(imageData);

        // 3. 执行模型推理（保持原逻辑）
        try {
          console.log('执行模型推理...');
          const feeds = { images: tensor };
          const results = await session.run(feeds);

          // 4. 结果后处理（修改：新增完整性判断，输出8种动作类型）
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

  // 图像预处理（保持原逻辑）
  const preprocessImage = (imageData) => {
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

    const data = new Float32Array(640 * 640 * 3);
    for (let i = 0; i < resizedData.data.length; i += 4) {
      data[i / 4 * 3] = resizedData.data[i] / 255.0;
      data[i / 4 * 3 + 1] = resizedData.data[i + 1] / 255.0;
      data[i / 4 * 3 + 2] = resizedData.data[i + 2] / 255.0;
    }

    return new ort.Tensor('float32', data, [1, 3, 640, 640]);
  };

  // ------------------------------ 新增：动作完整性计算工具函数 ------------------------------
  // 计算两点欧氏距离
  const calculateDistance = (p1, p2) => {
    if (!p1 || !p2) return 0;
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
  };

  // 计算三点形成的角度（度）
  const calculateAngle = (p1, p2, p3) => {
    if (!p1 || !p2 || !p3) return 0;
    const v1 = { x: p1.x - p2.x, y: p1.y - p2.y };
    const v2 = { x: p3.x - p2.x, y: p3.y - p2.y };
    const dotProduct = v1.x * v2.x + v1.y * v2.y;
    const mag1 = Math.sqrt(v1.x ** 2 + v1.y ** 2);
    const mag2 = Math.sqrt(v2.x ** 2 + v2.y ** 2);
    const cosAngle = Math.max(-1, Math.min(1, dotProduct / (mag1 * mag2)));
    return Math.acos(cosAngle) * (180 / Math.PI);
  };

  // 3. 新增：计算单个动作的完成度（0~1，越高越完整）
  const calculateActionCompletion = (baseAction, keypoints) => {
    // 关键点映射：按标签快速查询
    const kpMap = keypoints.reduce((map, kp) => {
      map[kp.label] = kp;
      return map;
    }, {});

    switch (baseAction) {
      // 俯卧撑完成度：肘部角度（下降深度）+ 躯干平直度
      case 'pushup':
        const pushupElbowAngle = calculateAngle(kpMap.left_shoulder, kpMap.left_elbow, kpMap.left_hand);
        const torsoAngle = calculateAngle(kpMap.left_shoulder, kpMap.left_hip, kpMap.left_knee); // 躯干是否平直
        return Math.max(0, Math.min(1,
          (180 - pushupElbowAngle) / 180 * 0.7 + // 肘部角度贡献70%（角度越小，下降越深）
          (180 - Math.abs(torsoAngle - 180)) / 180 * 0.3 // 躯干平直度贡献30%（越直越好）
        ));

      // 坐姿划船完成度：手-髋距离（拉近距离）+ 肘部角度
      case 'seated_row':
        const handHipDist = calculateDistance(kpMap.left_hand, kpMap.left_hip);
        const shoulderHipDist = calculateDistance(kpMap.left_shoulder, kpMap.left_hip);
        const rowElbowAngle = calculateAngle(kpMap.left_shoulder, kpMap.left_elbow, kpMap.left_hand);
        return Math.max(0, Math.min(1,
          (1 - handHipDist / shoulderHipDist) * 0.6 + // 手越近髋，完成度越高（贡献60%）
          (180 - rowElbowAngle) / 180 * 0.4 // 肘部角度越小，拉得越紧（贡献40%）
        ));

      // 坐姿肩推完成度：手-肩高度（推起高度）+ 肘部角度
      case 'seated_shoulder_press':
        const isHandAboveShoulder = kpMap.left_hand.y < kpMap.left_shoulder.y - 10; // 手高于肩（容差10px）
        const pressElbowAngle = calculateAngle(kpMap.left_shoulder, kpMap.left_elbow, kpMap.left_hand);
        return Math.max(0, Math.min(1,
          (isHandAboveShoulder ? 0.6 : 0) + // 手高于肩得60%基础分
          (180 - pressElbowAngle) / 180 * 0.4 // 肘部角度越大，推得越直（贡献40%）
        ));

      // 深蹲完成度：髋-膝位置（蹲深程度）+ 膝盖角度
      case 'squat':
        const isHipBelowKnee = kpMap.left_hip.y > kpMap.left_knee.y + 10; // 髋部低于膝（容差10px）
        const squatKneeAngle = calculateAngle(kpMap.left_hip, kpMap.left_knee, kpMap.left_ankle);
        return Math.max(0, Math.min(1,
          (isHipBelowKnee ? 0.5 : 0) + // 髋低于膝得50%基础分
          (180 - squatKneeAngle) / 180 * 0.5 // 膝盖角度越小，蹲得越深（贡献50%）
        ));

      default:
        return 0;
    }
  };

  // ------------------------------ 修改：动作识别逻辑（新增完整性判断） ------------------------------
  // 识别基础动作类型（pushup/seated_row等）
  const detectBaseAction = (keypoints) => {
    const kpMap = keypoints.reduce((map, kp) => {
      map[kp.label] = kp;
      return map;
    }, {});

    // 俯卧撑判断（原逻辑优化）
    const isPushup = () => {
      const elbowAngle = calculateAngle(kpMap.left_shoulder, kpMap.left_elbow, kpMap.left_hand);
      return elbowAngle < 120 && kpMap.left_shoulder.y > kpMap.left_hip.y * 0.95;
    };

    // 坐姿划船判断（原逻辑优化）
    const isSeatedRow = () => {
      const elbowAngle = calculateAngle(kpMap.left_shoulder, kpMap.left_elbow, kpMap.left_hand);
      const handHipDist = calculateDistance(kpMap.left_hand, kpMap.left_hip);
      const shoulderHipDist = calculateDistance(kpMap.left_shoulder, kpMap.left_hip);
      return elbowAngle < 130 && handHipDist < shoulderHipDist * 1.2;
    };

    // 坐姿肩推判断（原逻辑优化）
    const isSeatedShoulderPress = () => {
      const elbowAngle = calculateAngle(kpMap.left_shoulder, kpMap.left_elbow, kpMap.left_hand);
      return elbowAngle > 90 && kpMap.left_hand.y < kpMap.left_shoulder.y * 1.1;
    };

    // 深蹲判断（原逻辑优化）
    const isSquat = () => {
      const avgKneeAngle = (
        calculateAngle(kpMap.left_hip, kpMap.left_knee, kpMap.left_ankle) +
        calculateAngle(kpMap.right_hip, kpMap.right_knee, kpMap.right_ankle)
      ) / 2;
      return avgKneeAngle < 150 && kpMap.left_hip.y > kpMap.left_knee.y * 0.9;
    };

    if (isPushup()) return 'pushup';
    if (isSeatedRow()) return 'seated_row';
    if (isSeatedShoulderPress()) return 'seated_shoulder_press';
    if (isSquat()) return 'squat';
    return 'unknown';
  };

  // ------------------------------ 修改：结果后处理（输出8种动作类型） ------------------------------
  const postprocessResults = (results, origWidth, origHeight) => {
    const poses = [];

    if (!results.output0) {
      console.error('模型输出中未找到 output0');
      return poses;
    }

    const output = results.output0.data;
    const outputShape = results.output0.dims;
    if (outputShape.length !== 3) {
      console.error('模型输出维度不符合预期，期望 [1, N, M]，实际为', outputShape);
      return poses;
    }

    const numDetections = outputShape[2];
    const numParamsPerDetection = outputShape[1];

    for (let i = 0; i < numDetections; i++) {
      const detOffset = i * numParamsPerDetection;
      const confidence = output[detOffset + 4];
      if (confidence < 0.5) continue; // 过滤低置信度结果

      // 提取检测框（原逻辑）
      const x1 = output[detOffset] * origWidth;
      const y1 = output[detOffset + 1] * origHeight;
      const x2 = output[detOffset + 2] * origWidth;
      const y2 = output[detOffset + 3] * origHeight;

      // 提取16个自定义关键点（原逻辑）
      const keypoints = [];
      for (let j = 0; j < 16; j++) {
        const kpOffset = detOffset + 5 + j * 3;
        const x = output[kpOffset] * origWidth;
        const y = output[kpOffset + 1] * origHeight;
        const kpConf = output[kpOffset + 2];
        keypoints.push({
          x,
          y,
          label: CUSTOM_KEYPOINT_LABELS[j],
          confidence: kpConf
        });
      }

      // 4. 新增：先识别基础动作，再判断完整性，输出8种类型
      const baseAction = detectBaseAction(keypoints);
      let action = 'unknown';
      if (baseAction !== 'unknown') {
        const completion = calculateActionCompletion(baseAction, keypoints);
        // 根据完成度阈值判断动作类型（匹配你的8种标注）
        action = completion >= COMPLETION_THRESHOLDS[baseAction]
          ? `${baseAction}_complete`
          : `${baseAction}_incomplete`;
      }

      poses.push({
        bbox: { x1, y1, x2, y2 },
        keypoints,
        action, // 输出结果：如pushup_complete/seated_row_incomplete
        confidence,
        completion: baseAction !== 'unknown' ? completion : 0 // 附带完成度数值（可选）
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