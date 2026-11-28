import {SCENARIOS} from '../data/scenarios';
import type {Scenario} from '../types';

/**
 * 临时场景注册表。
 *
 * 场景对话已经是独立路由（/room/:scenarioId），内置场景可以直接按 id 从
 * SCENARIOS 里查回来；「自定义主题」生成的是运行时对象，没有固定 id，
 * 所以在这里登记一份，刷新页面后仍能把 /room/custom-xxx 还原成同一个场景。
 */
const STORAGE_KEY = 'fluencypulse.customScenarios';
const MAX_ENTRIES = 12;

let hydrated = false;
const cache = new Map<string, Scenario>();

function hydrate() {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as Scenario[]) : [];
    for (const item of list) {
      if (item?.id && item?.title) cache.set(item.id, item);
    }
  } catch {
    /* 隐私模式 / 数据损坏：忽略，退化为只能打开内置场景 */
  }
}

function persist() {
  if (typeof window === 'undefined') return;
  try {
    const list = Array.from(cache.values()).slice(-MAX_ENTRIES);
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* 忽略 */
  }
}

export function rememberScenario(scenario: Scenario): void {
  if (SCENARIOS.some((item) => item.id === scenario.id)) return;
  hydrate();
  cache.set(scenario.id, scenario);
  persist();
}

export function findScenario(id: string): Scenario | undefined {
  const builtIn = SCENARIOS.find((item) => item.id === id);
  if (builtIn) return builtIn;
  hydrate();
  return cache.get(id);
}
