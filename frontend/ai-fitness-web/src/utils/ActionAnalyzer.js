// 动作类型定义（扩展为8种，包含完整/不完整状态）
const ACTIONS = {
  PUSH_UP_COMPLETE: 'pushup_complete',
  PUSH_UP_INCOMPLETE: 'pushup_incomplete',
  SQUAT_COMPLETE: 'squat_complete',
  SQUAT_INCOMPLETE: 'squat_incomplete',
  SEATED_ROW_COMPLETE: 'seated_row_complete',
  SEATED_ROW_INCOMPLETE: 'seated_row_incomplete',
  SEATED_SHOULDER_PRESS_COMPLETE: 'seated_shoulder_press_complete',
  SEATED_SHOULDER_PRESS_INCOMPLETE: 'seated_shoulder_press_incomplete'
};

// 每个动作的MET值（完整动作和不完整动作使用不同系数）
const ACTION_MET = {
  [ACTIONS.PUSH_UP_COMPLETE]: 8.0,
  [ACTIONS.PUSH_UP_INCOMPLETE]: 5.0, // 不完整动作强度降低
  [ACTIONS.SQUAT_COMPLETE]: 7.5,
  [ACTIONS.SQUAT_INCOMPLETE]: 4.5,
  [ACTIONS.SEATED_ROW_COMPLETE]: 6.5,
  [ACTIONS.SEATED_ROW_INCOMPLETE]: 4.0,
  [ACTIONS.SEATED_SHOULDER_PRESS_COMPLETE]: 6.0,
  [ACTIONS.SEATED_SHOULDER_PRESS_INCOMPLETE]: 3.5
};

// 动作计数与完整性判断类
class ActionCounter {
  constructor() {
    // 初始化所有动作的计数和状态
    this.counts = {
      [ACTIONS.PUSH_UP_COMPLETE]: 0,
      [ACTIONS.PUSH_UP_INCOMPLETE]: 0,
      [ACTIONS.SQUAT_COMPLETE]: 0,
      [ACTIONS.SQUAT_INCOMPLETE]: 0,
      [ACTIONS.SEATED_ROW_COMPLETE]: 0,
      [ACTIONS.SEATED_ROW_INCOMPLETE]: 0,
      [ACTIONS.SEATED_SHOULDER_PRESS_COMPLETE]: 0,
      [ACTIONS.SEATED_SHOULDER_PRESS_INCOMPLETE]: 0
    };
    this.lastStates = {}; // 记录每个动作的上一帧状态
    this.KEYPOINT_LABELS = [
      'left_hand', 'right_hand',
      'left_elbow', 'right_elbow',
      'left_shoulder', 'right_shoulder',
      'left_hip', 'right_hip',
      'left_knee', 'right_knee',
      'left_ankle', 'right_ankle',
      'left_heel', 'right_heel',
      'left_foot-index', 'right_foot-index'
    ];
    // 完整性判断阈值（可根据标注数据调整）
    this.completionThresholds = {
      pushup: 0.8, // 完成度80%以上视为完整
      squat: 0.75,
      seated_row: 0.7,
      seated_shoulder_press: 0.7
    };
  }

  // 更新计数（输入模型识别的动作类型和关键点数据）
  update(actionType, poseData) {
    if (!actionType || !poseData || !poseData.keypoints) return this.counts;

    // 提取基础动作类型（如从pushup_complete中提取pushup）
    const baseAction = actionType.split('_')[0];
    // 判断当前动作阶段（如up/down）
    const kpMap = this._getKeypointMap(poseData.keypoints);
    const currentState = this._getActionState(baseAction, kpMap);
    const lastState = this.lastStates[baseAction] || null;

    // 仅在状态转换时判断完整性并计数
    if (lastState && currentState && lastState !== currentState) {
      if (this._isValidTransition(baseAction, lastState, currentState)) {
        // 计算动作完成度
        const completion = this._calculateCompletion(baseAction, kpMap);
        // 根据完成度判断是完整还是不完整动作
        const resultType = completion >= this.completionThresholds[baseAction]
          ? `${baseAction}_complete`
          : `${baseAction}_incomplete`;

        this.counts[resultType] += 1;
        console.log(`[${resultType}] 计数更新：${this.counts[resultType]}次`);
      }
    }

    // 更新状态记录
    this.lastStates[baseAction] = currentState;
    return this.counts;
  }

  // 将关键点数组转为映射表（便于按标签查询）
  _getKeypointMap(keypoints) {
    return keypoints.reduce((map, kp) => {
      map[kp.label] = kp;
      return map;
    }, {});
  }

  // 判断动作状态（基于16个关键点）
  _getActionState(baseAction, kpMap) {
    switch (baseAction) {
      case 'pushup':
        const pushupElbowAngle = this._calculateElbowAngle(kpMap);
        return pushupElbowAngle > 120 ? 'up' : 'down';

      case 'squat':
        const hipAngle = this._calculateHipAngle(kpMap);
        return hipAngle > 160 ? 'stand' : 'squat';

      case 'seated_row':
        const rowElbowAngle = this._calculateElbowAngle(kpMap);
        return rowElbowAngle > 150 ? 'release' : 'pull';

      case 'seated_shoulder_press':
        const pressElbowAngle = this._calculateElbowAngle(kpMap);
        return pressElbowAngle > 150 ? 'press' : 'lower';

      default:
        return 'unknown';
    }
  }

  // 判断状态转换是否有效
  _isValidTransition(baseAction, lastState, currentState) {
    const transitions = {
      pushup: { from: 'down', to: 'up' },
      squat: { from: 'squat', to: 'stand' },
      seated_row: { from: 'pull', to: 'release' },
      seated_shoulder_press: { from: 'lower', to: 'press' }
    };
    const { from, to } = transitions[baseAction] || {};
    return lastState === from && currentState === to;
  }

  // 计算动作完成度（0-1之间）
  _calculateCompletion(baseAction, kpMap) {
    switch (baseAction) {
      case 'pushup':
        // 俯卧撑完成度：肘部角度越小（下降越深）+ 身体越平直，完成度越高
        const elbowAngle = this._calculateElbowAngle(kpMap);
        const torsoAngle = this._calculateTorsoAngle(kpMap); // 新增：躯干平直度
        return Math.max(0, Math.min(1,
          (180 - elbowAngle) / 180 * 0.7 + // 肘部角度贡献70%
          (180 - Math.abs(torsoAngle - 180)) / 180 * 0.3 // 躯干平直度贡献30%
        ));

      case 'squat':
        // 深蹲完成度：髋部低于膝盖的程度 + 膝盖角度
        const isHipBelowKnee = this._isHipBelowKnee(kpMap);
        const kneeAngle = this._calculateHipAngle(kpMap);
        return Math.max(0, Math.min(1,
          (isHipBelowKnee ? 0.5 : 0) + // 髋部低于膝盖贡献50%
          (180 - kneeAngle) / 180 * 0.5 // 膝盖角度贡献50%
        ));

      // 坐姿划船和肩推的完成度计算逻辑类似，略...
      default:
        return 0.5; // 默认值
    }
  }

  // 以下为工具函数（与之前保持一致，略）
  _calculateElbowAngle(kpMap) { /* ... */ }
  _calculateHipAngle(kpMap) { /* ... */ }
  _isHipBelowKnee(kpMap) { /* ... */ }
  _calculateTorsoAngle(kpMap) { /* 新增：计算躯干角度（肩-髋连线） */ }
}

// 热量计算函数（保持原有逻辑，适配8种动作类型）
export function calculateCalories(actionType, count, weight, duration) {
  if (!ACTION_MET[actionType] || weight <= 0 || duration <= 0) return 0;
  const met = ACTION_MET[actionType];
  const hours = duration / 3600000;
  return Math.round(met * weight * hours * (1 + count / 50));
}

export function initActionAnalyzer() {
  const supportedActions = Object.values(ACTIONS).join(', ');
  console.log(`动作分析器初始化成功，支持动作：${supportedActions}`);
}

export { ACTIONS, ActionCounter };