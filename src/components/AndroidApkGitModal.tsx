import React, { useState } from 'react';
import { Check, Copy, Download, GitBranch, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface AndroidApkGitModalProps {
  open: boolean;
  onClose: () => void;
}

const GIT_COMMANDS = `git init
git add .
git commit -m "TRADEX AI 9-Agent Android Build"
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/tradex-ai.git
git push -u origin main`;

export const AndroidApkGitModal: React.FC<AndroidApkGitModalProps> = ({ open, onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const copyCommands = async () => {
    try {
      await navigator.clipboard.writeText(GIT_COMMANDS);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-[#0B121E] border border-white/15 rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#0F172A]">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Android APK & Git Repository
            </h2>
            <p className="text-xs text-slate-400">
              Install directly on Android or build a standalone APK via GitHub Actions
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-white/10 text-slate-300 hover:text-white min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Option 1: Direct Android App Install */}
          <div className="p-4 rounded-xl bg-[#090E17] border border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <h3 className="font-display font-semibold text-sm text-slate-100">
                    1. Instant Android Install (Standalone App)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Installs TRADEX AI onto your Android home screen with full-screen 3D & voice support.
                  </p>
                </div>
              </div>
              {isInstallable && !isInstalled && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install Now</span>
                </button>
              )}
            </div>

            {isInstalled ? (
              <p className="text-xs text-emerald-400 font-medium">
                Running in installed standalone app mode.
              </p>
            ) : isIOS ? (
              <p className="text-xs text-slate-300 leading-relaxed">
                On Safari iOS: tap <strong>Share</strong>, then tap <strong>Add to Home Screen</strong>.
              </p>
            ) : !isInstallable ? (
              <p className="text-xs text-slate-300 leading-relaxed">
                Open this URL in Android Chrome, tap the browser menu (⋮) in the top right, and select{' '}
                <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </p>
            ) : null}
          </div>

          {/* Option 2: Automated GitHub Actions APK Build */}
          <div className="p-4 rounded-xl bg-[#090E17] border border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <GitBranch className="w-5 h-5 text-sky-400 shrink-0" />
                <div>
                  <h3 className="font-display font-semibold text-sm text-slate-100">
                    2. Build & Download .APK via GitHub Actions
                  </h3>
                  <p className="text-xs text-slate-400">
                    Capacitor config &amp; GitHub workflow are included in this project.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyCommands()}
                className="px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200 hover:border-amber-400/50 flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[36px]"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Git'}</span>
              </button>
            </div>

            <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Export/download your project from AI Studio or push it to a GitHub repository:
              </li>
            </ol>

            <pre className="p-3 rounded-lg bg-[#070B12] border border-white/10 text-[11px] font-mono text-amber-200 overflow-x-auto leading-relaxed">
              {GIT_COMMANDS}
            </pre>

            <ol start={2} className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                GitHub Actions automatically runs <code className="font-mono text-sky-300">.github/workflows/build-android-apk.yml</code> (Node 22 + Java 17 + Capacitor 6 + Gradle) with zero manual Android Studio setup.
              </li>
              <li>
                Once complete, download <code className="font-mono text-emerald-300">TRADEX-AI.apk</code> directly from your repo&apos;s public <strong>Releases → Latest</strong> page (or share <code className="font-mono text-slate-100">https://github.com/&lt;USER&gt;/tradex-ai/releases/latest/download/TRADEX-AI.apk</code>).
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};
