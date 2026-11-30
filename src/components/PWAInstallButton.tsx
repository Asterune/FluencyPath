import React, {useState} from 'react';
import {Share, WifiOff, X} from 'lucide-react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`shrink-0 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-2xl bg-fp-surface-lowest text-fp-secondary border-2 border-fp-outline-variant border-b-4 hover:bg-fp-secondary-container active:border-b-2 active:translate-y-[2px] transition-all duration-100 ease-out whitespace-nowrap cursor-pointer font-display font-extrabold ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3 py-1.5 sm:px-4 sm:py-2 text-xs'
        }`}
      >
        {/* 图标的 display 交给外层 span：.material-symbols-outlined 自带 display:inline-block，
            直接写 sm:hidden / hidden 会被它覆盖，导致两个图标同时出现 */}
        <span className="sm:hidden inline-flex shrink-0" aria-hidden="true">
          <span className="material-symbols-outlined text-[16px]">download</span>
        </span>
        <span className="hidden sm:inline-flex shrink-0" aria-hidden="true">
          <span className="material-symbols-outlined text-[18px]">install_desktop</span>
        </span>
        <span>{isInstallable ? '安装应用' : '添加到主屏幕'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-fp-inverse-surface/60 p-4 backdrop-blur-xs"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-fp-surface-lowest p-6 border-2 border-fp-outline-variant border-b-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-extrabold text-fp-ink">
                  安装 FluencyPulse 到设备
                </h3>
                <p className="mt-1 text-sm text-fp-ink-variant">
                  像原生 App 一样全屏运行，支持离线查看历史学习报告与词库复习。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="关闭弹窗"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-fp-ink-variant hover:bg-fp-surface-low hover:text-fp-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-sm text-fp-ink-variant leading-relaxed">
              {isIOS ? (
                <>
                  <p className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-fp-secondary-container text-fp-on-secondary-container font-display font-extrabold text-xs inline-flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      在 Safari 浏览器底部工具栏点击
                      <strong className="mx-1 font-bold text-fp-ink inline-flex items-center gap-1">
                        分享 <Share className="w-3.5 h-3.5 inline" />
                      </strong>
                      按钮。
                    </span>
                  </p>
                  <p className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-fp-secondary-container text-fp-on-secondary-container font-display font-extrabold text-xs inline-flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      向下滑动菜单，选择
                      <strong className="mx-1 font-bold text-fp-ink">添加到主屏幕</strong>
                      并确认即可。
                    </span>
                  </p>
                </>
              ) : (
                <>
                  <p className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-fp-secondary-container text-fp-on-secondary-container font-display font-extrabold text-xs inline-flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      在 Chrome / Edge 地址栏右侧点击安装图标，或在手机浏览器右上角菜单中选择
                      <strong className="mx-1 font-bold text-fp-ink">
                        安装应用 / 添加到主屏幕
                      </strong>
                      。
                    </span>
                  </p>
                  <p className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-fp-secondary-container text-fp-on-secondary-container font-display font-extrabold text-xs inline-flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      若当前处于预览嵌入式框架中，请先在新标签页中打开应用地址以触发一键安装弹窗。
                    </span>
                  </p>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[46px] rounded-2xl bg-fp-primary-container text-fp-on-primary-container border-2 border-fp-primary border-b-4 hover:bg-fp-primary active:border-b-2 active:translate-y-[2px] font-display text-sm font-extrabold transition-all duration-100 cursor-pointer"
            >
              知道了
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-2xl bg-fp-inverse-surface px-3.5 py-2 text-xs font-semibold text-fp-inverse-ink border-2 border-fp-inverse-surface border-b-4"
    >
      <WifiOff className="w-3.5 h-3.5 text-fp-inverse-primary shrink-0" />
      <span>当前处于离线模式 · 历史报告与单词复习仍可正常使用</span>
    </div>
  );
};
