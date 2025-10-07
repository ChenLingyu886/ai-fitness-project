// 动作类型定义
const ACTIONS = {
  PUSH_UP: '俯卧撑',
  SQUAT: '深蹲',
  CHEST_PRESS: '坐姿器械推胸',
  ROWING: '坐姿划船'
};

// 每个动作的MET值（Metabolic Equivalent of Task，代谢当量，参考运动医学数据）
const ACTION_MET = {
  [ACTIONS.PUSH_UP]: 8.0,
  [ACTIONS.SQUAT]: 7.5,
  [ACTIONS.CHEST_PRESS]: 6.0,
  [ACTIONS.ROWING]: 6.5
};

// 动作计数类
class ActionCounter {
  constructor(actionType) {
    this.actionType = actionType;
    this.count = 0;
    this.lastState = null; // 记录上一帧的动作状态（如上升/下降）
    this.threshold = 0.7; // 状态变化阈值
  }

  update(poseData) {
    // 根据poseData（关键点数据）判断当前动作状态
    const currentState = this._getActionState(poseData);
    if (this.lastState !== null && currentState !== this.lastState) {
      // 状态变化，计数加1（如俯卧撑从下降到上升）
      if (this._isValidTransition(this.lastState, currentState)) {
        this.count += 1;
      }
    }
    this.lastState = currentState;
    return this.count;
  }

  _getActionState(poseData) {
    // 根据关键点计算当前动作状态（如俯卧撑的上升/下降）
    // 需针对每个动作编写逻辑
    if (this.actionType === ACTIONS.PUSH_UP) {
      // 计算肘部角度，判断状态
      const elbowAngle = this._calculateElbowAngle(poseData);
      return elbowAngle > 120 ? 'up' : 'down';
    }
    // 其他动作类似...
    return 'unknown';
  }

  _isValidTransition(lastState, currentState) {
    // 判断状态转换是否有效（如俯卧撑从down到up是有效计数）
    if (this.actionType === ACTIONS.PUSH_UP) {
      return lastState === 'down' && currentState === 'up';
    }
    return false;
  }

  _calculateElbowAngle(poseData) {
    // 计算肘部角度（示例，需根据实际关键点索引调整）
    const shoulder = poseData.shoulder;
    const elbow = poseData.elbow;
    const wrist = poseData.wrist;
    // 向量计算角度
    const v1 = [elbow.x - shoulder.x, elbow.y - shoulder.y];
    const v2 = [elbow.x - wrist.x, elbow.y - wrist.y];
    const dotProduct = v1[0] * v2[0] + v1[1] * v2[1];
    const mag1 = Math.sqrt(v1[0] ** 2 + v1[1] ** 2);
    const mag2 = Math.sqrt(v2[0] ** 2 + v2[1] ** 2);
    const cosAngle = dotProduct / (mag1 * mag2);
    return Math.acos(cosAngle) * (180 / Math.PI);
  }
}

// 热量计算
export function calculateCalories(actionType, count, weight, duration) {
  if (!ACTION_MET[actionType]) return 0;
  const met = ACTION_MET[actionType];
  // 公式：热量 = MET * 体重(kg) * 时间(小时)
  const hours = duration / 3600;
  let calories = met * weight * hours;
  // 根据次数调整（次数越多，实际消耗越多）
  calories *= (1 + count / 50);
  return Math.round(calories);
}

// 新增 initActionAnalyzer 函数导出，仅做初始化逻辑（这里示例为打印日志）
export function initActionAnalyzer() {
  console.log('动作分析器初始化成功');
  // 若有实际初始化逻辑（如加载配置、注册事件等），可在此补充
}

export { ACTIONS, ActionCounter };