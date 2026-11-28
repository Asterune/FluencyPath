import {flushSync} from 'react-dom';
import {useSyncExternalStore} from 'react';
import type {ActiveTab} from '../types';

/**
 * 极简历史路由 + iOS 原生质感转场。
 *
 * 目标（参考 PTE 道场）：
 *  1. 二级页面拥有独立历史记录 → iOS「添加到主屏幕」后左边缘拖动可原生返回；
 *  2. 进入二级页面：新页面从右侧滑入，上一页视差左移（View Transitions API）；
 *  3. 应用内返回按钮播放反向转场；
 *  4. 系统手势 / 浏览器返回键触发的 pop，iOS 上交给系统动画，不叠加第二套。
 *
 * 不引入 react-router：应用只有「4 个一级 tab + 场景对话二级页」两层结构，
 * 一个轻量 store 足够，也少一个依赖。
 */

export type AppRoute =
  | {name: 'tab'; tab: ActiveTab}
  | {name: 'room'; scenarioId: string};

export type NavDirection = 'push' | 'pop' | 'none';

export type NavigateOptions = {
  direction?: NavDirection;
  replace?: boolean;
};

const TAB_PATH: Record<ActiveTab, string> = {
  practice: '/',
  assessment: '/assessment',
  reports: '/reports',
  vocabulary: '/vocabulary',
};

const PATH_TAB: Record<string, ActiveTab> = {
  '/': 'practice',
  '/assessment': 'assessment',
  '/reports': 'reports',
  '/vocabulary': 'vocabulary',
};

const ROOM_PREFIX = '/room/';
const IDX_KEY = '__fpIdx';
const SCROLL_KEY = '__fpScroll';

export function tabPath(tab: ActiveTab): string {
  return TAB_PATH[tab];
}

export function roomPath(scenarioId: string): string {
  return `${ROOM_PREFIX}${encodeURIComponent(scenarioId)}`;
}

function normalize(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '');
  return clean || '/';
}

export function parseRoute(pathname: string = window.location.pathname): AppRoute {
  const path = normalize(pathname);
  if (path.startsWith(ROOM_PREFIX)) {
    const id = decodeURIComponent(path.slice(ROOM_PREFIX.length));
    if (id) return {name: 'room', scenarioId: id};
  }
  return {name: 'tab', tab: PATH_TAB[path] ?? 'practice'};
}

function sameRoute(a: AppRoute, b: AppRoute): boolean {
  if (a.name === 'room' && b.name === 'room') return a.scenarioId === b.scenarioId;
  if (a.name === 'tab' && b.name === 'tab') return a.tab === b.tab;
  return false;
}

/* ------------------------------------------------------------------ *
 * store
 * ------------------------------------------------------------------ */

let currentRoute: AppRoute =
  typeof window === 'undefined' ? {name: 'tab', tab: 'practice'} : parseRoute();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setRoute(next: AppRoute) {
  currentRoute = next;
  listeners.forEach((listener) => listener());
}

export function useAppRoute(): AppRoute {
  return useSyncExternalStore(
    subscribe,
    () => currentRoute,
    () => currentRoute
  );
}

export function getRoute(): AppRoute {
  return currentRoute;
}

/* ------------------------------------------------------------------ *
 * 历史记录
 * ------------------------------------------------------------------ */

function readIdx(): number {
  const value = (history.state as Record<string, unknown> | null)?.[IDX_KEY];
  return typeof value === 'number' ? value : 0;
}

/** 页面 CSS 里开了 scroll-behavior: smooth，切页时必须瞬间归位 */
function scrollInstantlyTo(top: number) {
  const root = document.documentElement;
  const previous = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  window.scrollTo(0, top);
  root.style.scrollBehavior = previous;
}

function rememberScroll() {
  const state = history.state;
  if (!state || typeof state !== 'object') return;
  try {
    history.replaceState({...state, [SCROLL_KEY]: window.scrollY}, '');
  } catch {
    /* Safari 隐私模式下 replaceState 可能被限流，忽略即可 */
  }
}

/** 冷启动 / 深链进来时补上历史索引，避免返回时把用户带出应用 */
function initHistory() {
  const state = (history.state as Record<string, unknown> | null) ?? {};
  if (typeof state[IDX_KEY] !== 'number') {
    try {
      history.replaceState({...state, [IDX_KEY]: 0}, '');
    } catch {
      /* 忽略 */
    }
  }
  // 修正未知路径（例如老链接 /home），避免地址栏停在不存在的路由上
  const path = normalize(window.location.pathname);
  if (!PATH_TAB[path] && !path.startsWith(ROOM_PREFIX)) {
    try {
      history.replaceState({...history.state, [IDX_KEY]: readIdx()}, '', '/');
    } catch {
      /* 忽略 */
    }
  }
  currentRoute = parseRoute();
}

/* ------------------------------------------------------------------ *
 * 转场
 * ------------------------------------------------------------------ */

type ViewTransitionLike = {
  finished: Promise<void>;
  ready: Promise<void>;
  updateCallbackDone: Promise<void>;
  skipTransition?: () => void;
};

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => ViewTransitionLike;
};

let activeTransition: ViewTransitionLike | null = null;
/** 应用内返回按钮触发的 history.back()，用来区分「系统侧滑」与「按钮返回」 */
let programmaticBack = false;

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    !!window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function supportsViewTransition(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof (document as ViewTransitionDocument).startViewTransition === 'function'
  );
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  if (/iP(hone|ad|od)/.test(ua)) return true;
  // iPadOS 13+ 伪装成 macOS：靠触点数区分
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const media = window.matchMedia?.('(display-mode: standalone)')?.matches;
  const legacy = (navigator as Navigator & {standalone?: boolean}).standalone;
  return !!media || legacy === true;
}

/**
 * iOS 的原生边缘侧滑由系统完成动画。若再加一套 View Transition，
 * 会出现「两次滑动」的叠加感，所以系统手势触发的 pop 不再自己动画。
 */
const NATIVE_GESTURE_ANIMATION = isIOS();

const NAV_EASE = 'cubic-bezier(.32,.72,0,1)';

function clearNavFlag() {
  if (!activeTransition) document.documentElement.removeAttribute('data-nav');
}

/** 浏览器不支持 View Transitions 时的兜底：内容区轻微位移淡入 */
function playFallback(direction: NavDirection) {
  if (prefersReducedMotion()) return;
  const el = document.querySelector<HTMLElement>('[data-view-shell]');
  if (!el || typeof el.animate !== 'function') return;
  const from = direction === 'push' ? 'translateX(24%)' : 'translateX(-18%)';
  el.animate(
    [
      {transform: from, opacity: 0.45},
      {transform: 'none', opacity: 1},
    ],
    {duration: 260, easing: NAV_EASE}
  );
}

function skipActiveTransition() {
  if (!activeTransition?.skipTransition) return;
  try {
    activeTransition.skipTransition();
  } catch {
    /* 忽略 */
  }
}

function runAnimation(update: () => void): ViewTransitionLike | null {
  skipActiveTransition();
  let transition: ViewTransitionLike;
  try {
    transition = (document as ViewTransitionDocument).startViewTransition!(async () => {
      // 关键：同步提交 React 更新，浏览器才拍得到「旧页面」快照
      flushSync(update);
      // 让浏览器完成布局后再拍新快照（宏任务：VT 回调里 rAF 可能不触发）
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    });
  } catch {
    flushSync(update);
    return null;
  }
  activeTransition = transition;
  transition.finished
    .catch(() => {})
    .then(() => {
      if (activeTransition === transition) {
        activeTransition = null;
        document.documentElement.removeAttribute('data-nav');
      }
    });
  return transition;
}

function runNav(direction: NavDirection, update: () => void) {
  if (direction === 'none') {
    runCrossFade(update);
    return;
  }
  if (!supportsViewTransition() || prefersReducedMotion()) {
    flushSync(update);
    if (!prefersReducedMotion()) {
      document.documentElement.dataset.nav = direction;
      playFallback(direction);
      window.setTimeout(clearNavFlag, 320);
    }
    return;
  }
  document.documentElement.dataset.nav = direction;
  runAnimation(update);
}

/** 没有横向方向的切换（tab 之间、深链纠错）：走浏览器默认淡化 */
function runCrossFade(update: () => void) {
  if (!supportsViewTransition() || prefersReducedMotion()) {
    flushSync(update);
    return;
  }
  // 上一次 push/pop 的方向标记可能还留着，必须先清掉，否则淡化会套用横滑关键帧
  document.documentElement.removeAttribute('data-nav');
  runAnimation(update);
}

/* ------------------------------------------------------------------ *
 * 对外 API
 * ------------------------------------------------------------------ */

/**
 * 进入新页面。
 * - push（默认）：写入新历史，播放「从右滑入」；
 * - replace：替换当前历史；
 * - direction: 'none'：不做横向转场（一级 tab 切换用它）。
 */
export function navigate(path: string, options: NavigateOptions = {}) {
  const {direction = 'push', replace = false} = options;
  if (path === `${window.location.pathname}${window.location.search}`) return;

  rememberScroll();

  runNav(direction, () => {
    if (replace) {
      history.replaceState({...history.state, [IDX_KEY]: readIdx(), [SCROLL_KEY]: 0}, '', path);
    } else {
      history.pushState({[IDX_KEY]: readIdx() + 1, [SCROLL_KEY]: 0}, '', path);
    }
    setRoute(parseRoute(path));
    scrollInstantlyTo(0);
  });
}

/**
 * 一级 tab 切换：替换当前历史，不做横向转场。
 * 底部 tab 就像原生 tab bar，不应该把每个 tab 都塞进历史栈。
 */
export function switchTab(tab: ActiveTab) {
  if (currentRoute.name === 'tab' && currentRoute.tab === tab) {
    window.scrollTo({top: 0, behavior: 'smooth'});
    return;
  }
  navigate(tabPath(tab), {replace: true, direction: 'none'});
}

/**
 * 返回上一页。
 * 应用内返回按钮走这里：history.back() → popstate 里播放反向转场。
 * 没有上一页（冷启动直接落在二级页）时回到 fallback，并替换当前历史。
 */
export function goBack(fallback = '/') {
  if (readIdx() > 0) {
    programmaticBack = true;
    history.back();
    // popstate 没来（例如 iOS 把页面放进 bfcache）时兜底复位
    window.setTimeout(() => {
      programmaticBack = false;
    }, 1200);
    return;
  }
  navigate(fallback, {direction: 'pop', replace: true});
}

/** 深链纠错：地址栏对齐到 path，不新增历史、不做横向动画 */
export function replaceSilently(path: string) {
  if (path === `${window.location.pathname}${window.location.search}`) return;
  runCrossFade(() => {
    history.replaceState({...history.state, [IDX_KEY]: readIdx()}, '', path);
    setRoute(parseRoute(path));
  });
}

/* ------------------------------------------------------------------ *
 * 浏览器返回 / 系统侧滑
 * ------------------------------------------------------------------ */

if (typeof window !== 'undefined') {
  initHistory();

  window.addEventListener('popstate', () => {
    const next = parseRoute();
    const fromGesture = !programmaticBack;
    programmaticBack = false;
    if (sameRoute(next, currentRoute)) return;

    const apply = () => {
      setRoute(next);
      const scroll = Number((history.state as Record<string, unknown> | null)?.[SCROLL_KEY] ?? 0);
      scrollInstantlyTo(Number.isFinite(scroll) ? scroll : 0);
    };

    // iOS 系统侧滑 / 返回键：交给系统动画，避免两套动画叠加
    if (fromGesture && NATIVE_GESTURE_ANIMATION) {
      apply();
      return;
    }

    runNav('pop', apply);
  });
}
