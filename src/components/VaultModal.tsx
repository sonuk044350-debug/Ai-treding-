import React, { useState } from 'react';
import { Download, FileText, Image as ImageIcon, Mic, Trash2, X } from 'lucide-react';
import type { SavedRecording, SavedReport, SavedScreenshot } from '../types/tradex.ts';

interface VaultModalProps {
  open: boolean;
  reports: SavedReport[];
  screenshots: SavedScreenshot[];
  recordings: SavedRecording[];
  onClose: () => void;
  onDeleteReport: (id: string) => void;
  onDeleteScreenshot: (id: string) => void;
  onDeleteRecording: (id: string) => void;
}

export const VaultModal: React.FC<VaultModalProps> = ({
  open,
  reports,
  screenshots,
  recordings,
  onClose,
  onDeleteReport,
  onDeleteScreenshot,
  onDeleteRecording,
}) => {
  const [tab, setTab] = useState<'reports' | 'screenshots' | 'recordings'>('reports');
  if (!open) return null;

  const downloadReportMarkdown = (r: SavedReport) => {
    const lines = [
      `# ${r.title}`,
      `Symbol: ${r.symbol} · Timeframe: ${r.timeframe} · Date: ${new Date(r.createdAt).toLocaleString()}`,
      '',
      `## Master AI Verdict: ${r.verdict.signal} (${r.verdict.confidence}% Confidence)`,
      `- Entry: ${r.verdict.entry}`,
      `- Stop Loss: ${r.verdict.stopLoss}`,
      `- TP1: ${r.verdict.takeProfit1} | TP2: ${r.verdict.takeProfit2}`,
      `- Risk/Reward: ${r.verdict.riskReward}`,
      `- Summary: ${r.verdict.executiveSummary}`,
      '',
      '## 9-Agent Desk Reports',
      ...r.agentAnalyses.map(
        (a) =>
          `### #${a.agentNumber} ${a.agentName} (${a.agentRole}) — ${a.signal} (${a.confidence}%)\nEntry: ${a.entry} | SL: ${a.stopLoss} | TP1: ${a.takeProfit1}\n${a.reasoning}\n`,
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tradex-report-${r.symbol}-${r.timeframe}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-[#0B121E] border border-white/15 rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#0F172A]">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Memory & Intelligence Vault
            </h2>
            <p className="text-xs text-slate-400">
              Saved 9-agent council reports · 3D & chart screenshots · Authorized recordings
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

        {/* Tabs */}
        <div className="flex items-center gap-2 px-5 py-2.5 border-b border-white/10 bg-[#090E17]">
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap ${
              tab === 'reports'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Reports ({reports.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('screenshots')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap ${
              tab === 'screenshots'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Screenshots ({screenshots.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('recordings')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap ${
              tab === 'recordings'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Recordings ({recordings.length})</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {tab === 'reports' &&
            (reports.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-12">
                No saved reports yet. Run All-9 Conference Mode and click &ldquo;Save Report&rdquo;.
              </p>
            ) : (
              reports.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-xl bg-[#090E17] border border-white/10 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display font-semibold text-sm text-slate-100">
                        {r.title}
                      </h3>
                      <p className="text-xs text-slate-400 font-mono">
                        {r.symbol} · {r.timeframe} · {new Date(r.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono text-xs font-bold ${
                          r.verdict.signal === 'BUY'
                            ? 'text-emerald-400'
                            : r.verdict.signal === 'SELL'
                              ? 'text-rose-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {r.verdict.signal} ({r.verdict.confidence}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => downloadReportMarkdown(r)}
                        className="p-2 rounded-lg border border-white/10 text-slate-300 hover:text-amber-300"
                        title="Export Markdown Report"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteReport(r.id)}
                        className="p-2 rounded-lg border border-white/10 text-slate-400 hover:text-rose-400"
                        title="Delete Report"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {r.verdict.executiveSummary}
                  </p>
                </div>
              ))
            ))}

          {tab === 'screenshots' &&
            (screenshots.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-12">
                No screenshots saved yet. Use the camera icon on the 3D Room or Live Chart.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {screenshots.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl overflow-hidden bg-[#090E17] border border-white/10"
                  >
                    <img
                      src={s.dataUrl}
                      alt={s.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-44 object-cover bg-black"
                    />
                    <div className="flex items-center justify-between px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-100 truncate">{s.title}</p>
                        <p className="text-[11px] font-mono text-slate-400">
                          {s.symbol} · {new Date(s.createdAt).toLocaleTimeString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={s.dataUrl}
                          download={`${s.symbol}-${s.id}.png`}
                          className="p-1.5 rounded border border-white/10 text-slate-300 hover:text-amber-300"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onDeleteScreenshot(s.id)}
                          className="p-1.5 rounded border border-white/10 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'recordings' &&
            (recordings.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-12">
                No authorized voice recordings yet. Tap &ldquo;Rec&rdquo; in the agent comms header to record.
              </p>
            ) : (
              recordings.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3.5 rounded-xl bg-[#090E17] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-medium text-slate-100">{rec.title}</p>
                    <p className="text-[11px] font-mono text-slate-400">
                      {rec.agentLabel} · {rec.durationSec}s · {new Date(rec.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <audio controls src={rec.dataUrl} className="h-8 max-w-[240px]" />
                    <button
                      type="button"
                      onClick={() => onDeleteRecording(rec.id)}
                      className="p-2 rounded-lg border border-white/10 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            ))}
        </div>
      </div>
    </div>
  );
};
