/*
 * The site's terms: each concept's name in the code, the one word every page uses for it in Chinese and in English, and
 * the words it has drifted to, which `npm run check:terms` rejects in new and changed text; a placeholder's name, such
 * as `{{entrant}}`, is not text. A concept missing here is added here first, then written in the catalogues and the
 * content.
 */

export interface Term {
  /** The concept's name in the spec and the code, with the other names the code still carries */
  code: string[];
  zh: string;
  en: string;

  /** Words the concept must not be called by, each matched against a line of text */
  drift: { zh: RegExp[]; en: RegExp[] };
}

export const GLOSSARY: Record<string, Term> = {
  benchmark: { code: ['Benchmark'], zh: '评测基准', en: 'benchmark', drift: { zh: [], en: [] } },
  task: { code: ['Task'], zh: '任务', en: 'task', drift: { zh: [], en: [] } },
  title: { code: ['title'], zh: '标题', en: 'title', drift: { zh: [/编号或名称/], en: [/id or name/i] } },
  run: { code: ['Run'], zh: '运行', en: 'run', drift: { zh: [], en: [] } },
  model: { code: ['Model'], zh: '模型', en: 'model', drift: { zh: [], en: [] } },
  harness: { code: ['Harness'], zh: '框架', en: 'harness', drift: { zh: [], en: [] } },
  combination: {
    code: ['Combination', 'entrant'],
    zh: '组合',
    en: 'combination',
    drift: { zh: [/参评组合/, /^模型 [·×] 框架$/], en: [/\bentrants?\b/i, /^Model [·×] harness$/] },
  },
  trajectory: { code: ['Trajectory'], zh: '轨迹', en: 'trajectory', drift: { zh: [], en: [] } },
  step: { code: ['Step', 'step_id'], zh: '步', en: 'step', drift: { zh: [], en: [] } },
  turn: { code: ['turn'], zh: '轮', en: 'turn', drift: { zh: [], en: [] } },
  check: { code: ['Check'], zh: '检查', en: 'check', drift: { zh: [], en: [] } },
  submission: { code: ['Submission'], zh: '提交', en: 'submission', drift: { zh: [], en: [] } },
  review: { code: ['Review'], zh: '复核', en: 'review', drift: { zh: [], en: [] } },
  footprint: { code: ['Footprint'], zh: '足迹', en: 'footprint', drift: { zh: [], en: [] } },
  node: { code: ['WorldNode'], zh: '节点', en: 'node', drift: { zh: [], en: [] } },
  layer: { code: ['WorldLayer'], zh: '层', en: 'layer', drift: { zh: [], en: [] } },
  visible: {
    code: ['TouchKind.seen'],
    zh: '可见',
    en: 'visible',
    drift: { zh: [/看见/, /已知/, /出现过/, /出现 \{\{\}\}/], en: [/\bappeared\b/i, /\{\{\}\} seen/] },
  },
  read: { code: ['TouchKind.read'], zh: '读取', en: 'read', drift: { zh: [/读取或查询/], en: [/read or queried/i] } },
  write: { code: ['TouchKind.write'], zh: '写入', en: 'written', drift: { zh: [/修改过/], en: [/read or changed/i, /^Changed$/] } },
  folded: { code: ['FoldGroup', 'fold'], zh: '折叠', en: 'folded', drift: { zh: [/收起的同层节点/], en: [/folded nodes of one level/i] } },
  readOrWritten: { code: ['visited'], zh: '读写', en: 'read or written', drift: { zh: [/访问 \{\{\}\}/, /^访问$/], en: [/\bvisited\b/i] } },
  earlierSteps: { code: ['history'], zh: '过往步骤', en: 'earlier steps', drift: { zh: [/此前/, /过往轮次/], en: [/earlier rounds/i] } },
  currentStep: { code: ['current'], zh: '当前步骤', en: 'current step', drift: { zh: [/本步/, /当前轮次/], en: [/this step\b/i, /current round/i] } },
  containment: { code: ['WorldNode.parent', 'guide'], zh: '归属', en: 'belongs to', drift: { zh: [], en: [] } },
  layerRelation: { code: ['WorldEdge', 'edge'], zh: '同层关系', en: 'relation within a layer', drift: { zh: [], en: [] } },
  crossLayerLink: { code: ['links', 'link'], zh: '跨层关联', en: 'link across layers', drift: { zh: [], en: [] } },
};
