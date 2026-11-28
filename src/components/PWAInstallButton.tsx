import React, {useState} from 'react';
import {Download, Share, WifiOff, X} from 'lucide-react';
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
        className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
          compact
            ? 'px-3 py-2 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200'
            : 'px-4 py-2 text-sm text-white bg-[#1D4ED8] hover:bg-[#1E40AF]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{isInstallable ? '安装应用' : '添加到主屏幕'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  安装 FluencyPulse 到设备
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  像原生 App 一样全屏运行，支持离线查看历史学习报告与词库复习。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="关闭弹窗"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-sm text-slate-700 leading-relaxed">
              {isIOS ? (
                <>
                  <p className="flex items-start gap-2.5">
                    <span className="font-mono-num text-xs font-semibold text-[#1D4ED8] mt-0.5">
                      01.
                    </span>
                    <span>
                      在 Safari 浏览器底部工具栏点击
                      <strong className="mx-1 font-semibold text-slate-900 inline-flex items-center gap-1">
                        分享 <Share className="w-3.5 h-3.5 inline" />
                      </strong>
                      按钮。
                    </span>
                  </p>
                  <p className="flex items-start gap-2.5">
                    <span className="font-mono-num text-xs font-semibold text-[#1D4ED8] mt-0.5">
                      02.
                    </span>
                    <span>
                      向下滑动菜单，选择
                      <strong className="mx-1 font-semibold text-slate-900">
                        添加到主屏幕
                      </strong>
                      并确认即可。
                    </span>
                  </p>
                </>
              ) : (
                <>
                  <p className="flex items-start gap-2.5">
                    <span className="font-mono-num text-xs font-semibold text-[#1D4ED8] mt-0.5">
                      01.
                    </span>
                    <span>
                      在 Chrome / Edge 地址栏右侧点击安装图标，或在手机浏览器右上角菜单中选择
                      <strong className="mx-1 font-semibold text-slate-900">
                        安装应用 / 添加到主屏幕
                      </strong>
                      。
                    </span>
                  </p>
                  <p className="flex items-start gap-2.5">
                    <span className="font-mono-num text-xs font-semibold text-[#1D4ED8] mt-0.5">
                      02.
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
              className="mt-6 w-full min-h-[44px] rounded-xl bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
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
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-lg border border-slate-700"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>当前处于离线模式 · 历史报告与单词复习仍可正常使用</span>
    </div>
  );
};
