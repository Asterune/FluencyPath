#!/usr/bin/env node
/**
 * 生成 PWA 图标（用 headless Chrome 把 SVG 渲染成精确尺寸的 PNG）。
 *
 *   node scripts/generate-icons.mjs
 *
 * 输出：
 *   public/pwa-192x192.png           圆角、四角透明（any）
 *   public/pwa-512x512.png           同上，大图
 *   public/pwa-maskable-512x512.png  满版底色 + 安全区内图形（maskable）
 *   public/apple-touch-icon.png      180，满版底色（iOS 不支持透明）
 *
 * 改品牌色只需要改下面的 BRAND / ACCENT。
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public');

const BRAND = '#2D6B00';
const ACCENT = '#89DB57';

const CHROME_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  process.env.CHROME_PATH,
].filter(Boolean);

const chrome = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!chrome) {
  console.error('未找到 Chrome / Chromium，可用 CHROME_PATH 环境变量指定可执行文件。');
  process.exit(1);
}

/** 512×512 坐标系里的五根声波条 */
const BARS = [
  {x: 116, barY: 216, w: 36, h: 80, opacity: 0.85, fill: '#FFFFFF'},
  {x: 176, barY: 152, w: 36, h: 208, opacity: 1, fill: '#FFFFFF'},
  {x: 238, barY: 112, w: 36, h: 288, opacity: 1, fill: '#FFFFFF'},
  {x: 300, barY: 168, w: 36, h: 176, opacity: 1, fill: '#FFFFFF'},
  {x: 360, barY: 216, w: 36, h: 80, opacity: 1, fill: ACCENT},
];

function bars(scale = 1) {
  // 以 256,256 为中心缩放，用于 maskable / touch icon 的安全区
  const cx = 256;
  const cy = 256;
  return BARS.map(({x, barY, w, h, opacity, fill}) => {
    const bx = cx + (x - cx) * scale;
    const by = cy + (barY - cy) * scale;
    return `<rect x="${bx}" y="${by}" width="${w * scale}" height="${h * scale}" rx="${18 * scale}" fill="${fill}" fill-opacity="${opacity}"/>`;
  }).join('');
}

function svg({rounded, scale, size}) {
  const background = rounded
    ? `<rect width="512" height="512" rx="112" fill="${BRAND}"/>`
    : `<rect width="512" height="512" fill="${BRAND}"/>`;
  // 必须写死像素尺寸：headless Chrome 的 window-size 不等于布局视口，
  // 用 100vw/100vh 会让图标被放大后裁切。
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512" fill="none">${background}${bars(scale)}</svg>`;
}

const JOBS = [
  {file: 'pwa-192x192.png', size: 192, rounded: true, scale: 1},
  {file: 'pwa-512x512.png', size: 512, rounded: true, scale: 1},
  // maskable：图形收进中心 60%，避免被系统圆形/圆角遮罩裁掉
  {file: 'pwa-maskable-512x512.png', size: 512, rounded: false, scale: 0.6},
  {file: 'apple-touch-icon.png', size: 180, rounded: false, scale: 0.82},
];

for (const job of JOBS) {
  const tmp = path.join(OUT_DIR, `.tmp-icon-${job.size}.html`);
  const out = path.join(OUT_DIR, job.file);
  fs.writeFileSync(
    tmp,
    `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;width:${job.size}px;height:${job.size}px;background:transparent;overflow:hidden}svg{display:block}</style>${svg(job)}`
  );

  execFileSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--default-background-color=00000000',
      '--virtual-time-budget=800',
      `--window-size=${job.size},${job.size}`,
      `--screenshot=${out}`,
      `file://${tmp}`,
    ],
    {stdio: 'ignore'}
  );

  fs.rmSync(tmp);
  console.log(`✓ ${path.relative(ROOT, out)}  (${job.size}×${job.size})`);
}
