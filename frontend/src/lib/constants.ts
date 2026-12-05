/** 全局共享的领域常量：关系类型、证据状态、立场。
 *  颜色与 index.css 的「纸上星图」设计系统保持一致：
 *  低饱和、可印刷的地图着色，而不是屏幕霓虹。 */

export const KIND_LABEL: Record<string, string> = {
  fact: '事实不同',
  premise: '前提不同',
  goal: '目标不同',
  population: '人群不同',
  time: '时间不同',
  value: '价值取向不同',
  complementary: '观点互补',
  contradiction: '真正矛盾',
}

/** 关系的一句话释义，用于图例与悬浮提示，让普通用户看得懂。 */
export const KIND_HINT: Record<string, string> = {
  fact: '双方对客观事实的认识不同',
  premise: '双方默认的前提条件不同',
  goal: '双方追求的目标不同',
  population: '双方讨论的人群不同',
  time: '双方讨论的时间背景不同',
  value: '双方重视的价值不同',
  complementary: '两者其实可以同时成立',
  contradiction: '核心主张直接冲突',
}

export const KIND_COLOR: Record<string, string> = {
  fact: '#a8432f',
  premise: '#8a6114',
  goal: '#4b5478',
  population: '#3f6349',
  time: '#3e6b7a',
  value: '#7c4a61',
  complementary: '#4a6b4f',
  contradiction: '#9e2b1c',
}

/** 连线样式：实线 = 冲突性，虚线 = 视角差异，点线 = 互补 */
export const KIND_DASH: Record<string, string | undefined> = {
  contradiction: undefined,
  fact: undefined,
  premise: '7 5',
  goal: '7 5',
  population: '7 5',
  time: '7 5',
  value: '7 5',
  complementary: '2 5',
}

export const STANCE_LABEL: Record<string, string> = {
  support: '支持',
  oppose: '反对',
  conditional: '有条件',
  supplement: '补充视角',
}

export const STANCE_COLOR: Record<string, string> = {
  support: '#3f6349',
  oppose: '#a2402c',
  conditional: '#8a6114',
  supplement: '#4b5478',
}

export const STANCE_SOFT: Record<string, string> = {
  support: '#e2e9df',
  oppose: '#f2ddd4',
  conditional: '#f2e7cf',
  supplement: '#e4e4ee',
}

export const EV_STATUS_LABEL: Record<string, string> = {
  supported: '有材料支持',
  refuted: '有材料反驳',
  disputed: '存在争议',
  insufficient: '证据不足',
}

export const EV_STATUS_COLOR: Record<string, string> = {
  supported: '#3f6349',
  refuted: '#a2402c',
  disputed: '#8a6114',
  insufficient: '#665f4f',
}

export const RELATION_LABEL: Record<string, string> = {
  direct_support: '直接支持',
  partial_support: '部分支持',
  refute: '反驳',
  irrelevant: '无关',
  unknown: '无法判断',
}

export const RELATION_COLOR: Record<string, string> = {
  direct_support: '#3f6349',
  partial_support: '#4a6b4f',
  refute: '#a2402c',
  irrelevant: '#6b6453',
  unknown: '#665f4f',
}
