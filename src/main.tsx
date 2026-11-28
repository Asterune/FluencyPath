import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(<App />);

/**
 * 冷启动占位（index.html 里的 #boot）：应用挂载后淡出并移除。
 *
 * 三重保障，避免占位层一直挡在页面上：
 *  1. requestAnimationFrame：正常情况下一帧后就走；
 *  2. setTimeout 兜底：窗口被藏到后台时 rAF 会暂停，定时器仍会执行；
 *  3. visibilitychange：回到前台时立刻收掉。
 * 占位层本身 pointer-events: none，即使没来得及收掉也不会挡住点击。
 */
let bootDismissed = false;

function dismissBootSplash() {
  if (bootDismissed) return;
  const boot = document.getElementById('boot');
  if (!boot) return;
  bootDismissed = true;
  boot.classList.add('is-hidden');
  window.setTimeout(() => boot.remove(), 260);
}

requestAnimationFrame(dismissBootSplash);
window.setTimeout(dismissBootSplash, 1200);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') dismissBootSplash();
});
