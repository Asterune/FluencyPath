#!/usr/bin/env node
/**
 * 生成 iOS「添加到主屏幕」的开屏图（apple-touch-startup-image）。
 *
 * 为什么需要它：PWA 冷启动时，浏览器先显示 iOS 原生开屏图，再显示我们的
 * HTML 启动占位。没有开屏图的话，中间会白屏闪一下。
 *
 * 实现方式：用 headless Chrome 按每个设备分辨率截一张 HTML 图，
 * 画面与 index.html 里的 #boot 占位保持同一套排版（同底色、同图标、同字标），
 * 于是「原生开屏 → HTML 占位 → 应用」三帧衔接起来看不出跳变。
 *
 * 用法：node scripts/generate-splash.mjs
 * 输出：public/splash/splash-<宽>x<高>.png
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public/splash');
const ICON = path.join(ROOT, 'public/pwa-192x192.png');

const CHROME_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  process.env.CHROME_PATH,
].filter(Boolean);

/** 需要与 index.html 里的 media query 一一对应 */
const SIZES = [
  [750, 1334],
  [1125, 2436],
  [1170, 2532],
  [1179, 2556],
  [1206, 2622],
  [1242, 2208],
  [1242, 2688],
  [1284, 2778],
  [1290, 2796],
  [1320, 2868],
  [828, 1792],
  [1640, 2360],
  [1668, 2388],
  [2048, 2732],
];

const chrome = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!chrome) {
  console.error('未找到 Chrome / Chromium，可用 CHROME_PATH 环境变量指定可执行文件。');
  process.exit(1);
}

const iconData = `data:image/png;base64,${fs.readFileSync(ICON).toString('base64')}`;

function html(width, height) {
  const unit = Math.min(width, height);
  const mark = Math.round(unit * 0.26);
  const radius = Math.round(mark * 0.26);
  const name = Math.round(unit * 0.062);
  const tag = Math.round(unit * 0.026);
  return `<!doctype html>
<html><head><meta charset="utf-8" />
<style>
  html, body { margin: 0; height: 100%; background: #f8faf7; }
  body {
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  img { width: ${mark}px; height: ${mark}px; border-radius: ${radius}px;
        box-shadow: 0 ${Math.round(mark * 0.2)}px ${Math.round(mark * 0.45)}px -${Math.round(mark * 0.2)}px rgba(29,78,216,.55); }
  .name { margin-top: ${Math.round(unit * 0.05)}px; font-size: ${name}px; font-weight: 800;
          letter-spacing: -0.02em; color: #2d6b00; }
  .tag { margin-top: ${Math.round(unit * 0.012)}px; font-size: ${tag}px; color: #697261; letter-spacing: .04em; }
</style></head>
<body>
  <img src="${iconData}" alt="" />
  <div class="name">FluencyPulse</div>
  <div class="tag">AI 英语口语教练</div>
</body></html>`;
}

fs.mkdirSync(OUT_DIR, {recursive: true});

for (const [width, height] of SIZES) {
  const tmp = path.join(OUT_DIR, `.tmp-${width}x${height}.html`);
  const out = path.join(OUT_DIR, `splash-${width}x${height}.png`);
  fs.writeFileSync(tmp, html(width, height));
  execFileSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--virtual-time-budget=1500',
      `--window-size=${width},${height}`,
      `--screenshot=${out}`,
      `file://${tmp}`,
    ],
    {stdio: 'ignore'}
  );
  fs.rmSync(tmp);
  const size = (fs.statSync(out).size / 1024).toFixed(0);
  console.log(`✓ ${path.relative(ROOT, out)}  (${width}×${height}, ${size} KB)`);
}
