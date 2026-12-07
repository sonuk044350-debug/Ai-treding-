import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Eye,
  FolderArchive,
  LayoutGrid,
  Radio,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  AGENTS,
  GLOBAL_MARKETS,
  type AgentId,
  type ChatMessage,
  type ConferenceResult,
  type LanguageMode,
  type MarketSnapshot,
  type PriceAlert,
  type SavedRecording,
  type SavedReport,
  type SavedScreenshot,
  type SignalAction,
  type Timeframe,
} from './types/tradex.ts';
import { ConferenceRoom3D } from './components/ConferenceRoom3D.tsx';
import { MarketChart } from './components/MarketChart.tsx';
import { AgentCommsPanel } from './components/AgentCommsPanel.tsx';
import { VaultModal } from './components/VaultModal.tsx';
import { AndroidApkGitModal } from './components/AndroidApkGitModal.tsx';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall.ts';
import {
  AuthorizedRecorder,
  VoiceController,
  parseVoiceCommand,
} from './utils/voiceEngine.ts';

export default function App() {
  const [symbol, setSymbol] = useState<string>('BTCUSDT');
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);

  const [selectedAgentId, setSelectedAgentId] = useState<AgentId>('1');
  const [speakingAgentId, setSpeakingAgentId] = useState<AgentId | null>(null);
  const [voiceAmplitude, setVoiceAmplitude] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<'overview' | 'focus_selected' | 'master'>('overview');

  const [mode, setMode] = useState<'single' | 'all9'>('single');
  const [language, setLanguage] = useState<LanguageMode>('auto');
  const [useNeuralTts, setUseNeuralTts] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [memories, setMemories] = useState<Record<AgentId, ChatMessage[]>>({
    '1': [],
    '2': [],
    '3': [],
    '4': [],
    '5': [],
    '6': [],
    '7': [],
    '8': [],
    '9': [],
    master: [],
  });
  const [conference, setConference] = useState<ConferenceResult | null>(null);
  const [agentSignals, setAgentSignals] = useState<Partial<Record<AgentId, SignalAction>>>({});

  // Vault & Alerts
  const [vaultOpen, setVaultOpen] = useState(false);
  const [apkModalOpen, setApkModalOpen] = useState(false);
  const [reports, setReports] = useState<SavedReport[]>([]);
  const [screenshots, setScreenshots] = useState<SavedScreenshot[]>([]);
  const [recordings, setRecordings] = useState<SavedRecording[]>([]);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);

  const { isInstallable, isInstalled, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  // Mobile responsive view switcher (desktop renders full workspace; mobile switches smoothly)
  const [mobileTab, setMobileTab] = useState<'room' | 'chart' | 'comms'>('room');

  // Voice & Recording state
  const [isListening, setIsListening] = useState(false);
  const [inVoiceCall, setInVoiceCall] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [isRecording, setIsRecording] = useState(false);

  const voiceRef = useRef<VoiceController | null>(null);
  const recorderRef = useRef<AuthorizedRecorder | null>(null);
  const capture3DFnRef = useRef<(() => string | null) | null>(null);
  const briefingAbortRef = useRef(false);
  const inVoiceCallRef = useRef(false);
  inVoiceCallRef.current = inVoiceCall;

  if (!voiceRef.current) voiceRef.current = new VoiceController();
  if (!recorderRef.current) recorderRef.current = new AuthorizedRecorder();

  const currentInstrument = useMemo(
    () => GLOBAL_MARKETS.find((m) => m.symbol === symbol) ?? GLOBAL_MARKETS[0],
    [symbol],
  );

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 3500);
  }, []);

  // Load initial Vault & Selected Agent Memory
  useEffect(() => {
    fetch('/api/vault')
      .then((r) => r.json())
      .then((data) => {
        if (data.reports) setReports(data.reports);
        if (data.screenshots) setScreenshots(data.screenshots);
        if (data.recordings) setRecordings(data.recordings);
        if (data.alerts) setAlerts(data.alerts);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch(`/api/memory/${selectedAgentId}`)
      .then((r) => r.json())
      .then((data: { messages?: ChatMessage[] }) => {
        if (Array.isArray(data.messages)) {
          setMemories((prev) => ({ ...prev, [selectedAgentId]: data.messages ?? [] }));
        }
      })
      .catch(() => {});
  }, [selectedAgentId]);

  // Fetch live global market feed & poll every 12s
  const fetchMarket = useCallback(async () => {
    setMarketLoading(true);
    setMarketError(null);
    try {
      const res = await fetch(
        `/api/market/snapshot?symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(timeframe)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to fetch market feed.');
      }
      setSnapshot(data as MarketSnapshot);
    } catch (err) {
      setMarketError(err instanceof Error ? err.message : 'Market feed unavailable.');
    } finally {
      setMarketLoading(false);
    }
  }, [symbol, timeframe]);

  useEffect(() => {
    void fetchMarket();
    const timer = window.setInterval(() => {
      void fetchMarket();
    }, 12000);
    return () => window.clearInterval(timer);
  }, [fetchMarket]);

  // Check price alerts against live price
  useEffect(() => {
    if (!snapshot) return;
    alerts.forEach((a) => {
      if (a.symbol === snapshot.symbol && !a.triggered) {
        const hit =
          (a.condition === 'ABOVE' && snapshot.price >= a.targetPrice) ||
          (a.condition === 'BELOW' && snapshot.price <= a.targetPrice);
        if (hit) {
          notify(`Alert Triggered: ${a.symbol} reached ${snapshot.price.toFixed(currentInstrument.decimals)}`);
          setAlerts((prev) => prev.map((x) => (x.id === a.id ? { ...x, triggered: true } : x)));
          void fetch(`/api/alerts/${a.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ triggered: true }),
          });
        }
      }
    });
  }, [snapshot, alerts, currentInstrument.decimals, notify]);

  // Call timer
  useEffect(() => {
    if (!inVoiceCall) {
      setCallSeconds(0);
      return;
    }
    const id = window.setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [inVoiceCall]);

  const interruptVoice = useCallback(() => {
    briefingAbortRef.current = true;
    voiceRef.current?.stopSpeaking();
    setSpeakingAgentId(null);
    setVoiceAmplitude(0);
  }, []);

  const speakForAgent = useCallback(
    async (agentId: AgentId, text: string) => {
      const profile = AGENTS.find((a) => a.id === agentId) ?? AGENTS[0];
      setSpeakingAgentId(agentId);
      setSelectedAgentId(agentId);
      try {
        await voiceRef.current?.speakAgent({
          agent: profile,
          text,
          language,
          useNeuralTts,
          onAmplitude: (amp) => setVoiceAmplitude(amp),
        });
      } finally {
        setSpeakingAgentId(null);
        setVoiceAmplitude(0);
      }
    },
    [language, useNeuralTts],
  );

  // Trigger All-9 Simultaneous Conference + Sequential Voice Briefing
  const runConference = useCallback(
    async (customPrompt?: string) => {
      const promptText =
        customPrompt?.trim() ||
        `Analyze ${symbol} on ${timeframe} using SMC, ICT, liquidity, macro, quant, volatility, and risk management. Deliver final BUY/SELL/WAIT verdict.`;
      interruptVoice();
      setMode('all9');
      setIsBusy(true);
      setBannerError(null);
      briefingAbortRef.current = false;

      try {
        const res = await fetch('/api/agents/conference', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: promptText, language, symbol, timeframe }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Conference execution failed.');

        const result = data as ConferenceResult;
        setConference(result);

        // Update 3D seat signals for all 9 agents + Master AI
        const nextSignals: Partial<Record<AgentId, SignalAction>> = {
          master: result.masterVerdict.signal,
        };
        result.agentAnalyses.forEach((a) => {
          nextSignals[a.agentId] = a.signal;
        });
        setAgentSignals(nextSignals);

        // Sequential one-by-one voice briefing (1..9 -> Master AI)
        for (const item of result.agentAnalyses) {
          if (briefingAbortRef.current) break;
          setCameraPreset('focus_selected');
          await speakForAgent(item.agentId, item.spokenScript);
        }
        if (!briefingAbortRef.current) {
          setCameraPreset('master');
          await speakForAgent('master', result.masterVerdict.spokenScript);
        }
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'All-9 conference error.');
      } finally {
        setIsBusy(false);
      }
    },
    [symbol, timeframe, language, interruptVoice, speakForAgent],
  );

  // Send message in Single Mode or All-9 Mode
  const handleSendMessage = useCallback(
    async (rawText: string, overrideAgentId?: AgentId) => {
      const cmd = parseVoiceCommand(rawText);
      if (cmd.interrupt) {
        interruptVoice();
        return;
      }
      if (cmd.triggerAllNine || mode === 'all9') {
        await runConference(rawText);
        return;
      }

      const targetId = overrideAgentId ?? cmd.agentSwitch ?? selectedAgentId;
      if (cmd.agentSwitch) {
        setSelectedAgentId(cmd.agentSwitch);
        setCameraPreset(cmd.agentSwitch === 'master' ? 'master' : 'focus_selected');
      }

      interruptVoice();
      setIsBusy(true);
      setBannerError(null);

      try {
        const res = await fetch('/api/agents/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agentId: targetId,
            message: rawText,
            language,
            symbol,
            timeframe,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Agent response failed.');

        const { reply, memory } = data as { reply: ChatMessage; memory: ChatMessage[] };
        setMemories((prev) => ({ ...prev, [targetId]: memory }));
        if (reply.signal) {
          setAgentSignals((prev) => ({ ...prev, [targetId]: reply.signal }));
        }

        await speakForAgent(targetId, reply.content);

        // If in private voice call, auto-resume listening after agent finishes speaking
        if (inVoiceCallRef.current) {
          startVoiceTurn(targetId);
        }
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Agent communication failed.');
      } finally {
        setIsBusy(false);
      }
    },
    [mode, selectedAgentId, language, symbol, timeframe, interruptVoice, runConference, speakForAgent],
  );

  const startVoiceTurn = useCallback(
    (forcedAgentId?: AgentId) => {
      if (!voiceRef.current?.isSpeechRecognitionSupported()) {
        setBannerError('Voice recognition requires Chrome/Edge/Android WebView speech support.');
        setInVoiceCall(false);
        return;
      }
      setIsListening(true);
      let latestTranscript = '';
      voiceRef.current.startListening({
        language,
        onTranscript: (text, isFinal) => {
          latestTranscript = text;
          if (isFinal && text) {
            voiceRef.current?.stopListening();
            setIsListening(false);
            void handleSendMessage(text, forcedAgentId);
          }
        },
        onEnd: () => {
          setIsListening(false);
          if (!latestTranscript && inVoiceCallRef.current) {
            // keep call alive gracefully
          }
        },
        onError: (msg) => {
          setIsListening(false);
          if (msg !== 'no-speech') setBannerError(`Voice input: ${msg}`);
        },
      });
    },
    [language, handleSendMessage],
  );

  const handleToggleListening = () => {
    if (isListening) {
      voiceRef.current?.stopListening();
      setIsListening(false);
      return;
    }
    interruptVoice();
    startVoiceTurn();
  };

  const handleToggleVoiceCall = () => {
    if (inVoiceCall) {
      setInVoiceCall(false);
      voiceRef.current?.stopListening();
      setIsListening(false);
      interruptVoice();
      notify('Voice call ended.');
    } else {
      setMode('single');
      setInVoiceCall(true);
      setCameraPreset(selectedAgentId === 'master' ? 'master' : 'focus_selected');
      notify(`Private voice call connected with ${AGENTS.find((a) => a.id === selectedAgentId)?.name}`);
      startVoiceTurn(selectedAgentId);
    }
  };

  const handleToggleRecording = async () => {
    if (isRecording) {
      try {
        const result = await recorderRef.current!.stop();
        setIsRecording(false);
        const agent = AGENTS.find((a) => a.id === selectedAgentId);
        const rec: SavedRecording = {
          id: `rec-${Date.now()}`,
          title: `${symbol} ${timeframe} Voice Session`,
          agentLabel: mode === 'all9' ? 'All 9 Conference' : `#${agent?.number ?? ''} ${agent?.name ?? ''}`,
          durationSec: result.durationSec,
          createdAt: new Date().toISOString(),
          mimeType: result.mimeType,
          dataUrl: result.dataUrl,
        };
        const res = await fetch('/api/vault/recordings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(rec),
        });
        const data = await res.json();
        if (data.recordings) setRecordings(data.recordings);
        notify('Authorized recording saved to Vault.');
      } catch (err) {
        setIsRecording(false);
        setBannerError(err instanceof Error ? err.message : 'Failed to save recording.');
      }
    } else {
      try {
        await recorderRef.current!.start();
        setIsRecording(true);
        notify('Recording authorized microphone audio...');
      } catch {
        setBannerError('Microphone permission required for authorized voice recording.');
      }
    }
  };

  const handleSaveScreenshot = async (dataUrl: string, title: string) => {
    const shot: SavedScreenshot = {
      id: `shot-${Date.now()}`,
      title,
      symbol,
      createdAt: new Date().toISOString(),
      dataUrl,
    };
    const res = await fetch('/api/vault/screenshots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(shot),
    });
    const data = await res.json();
    if (data.screenshots) setScreenshots(data.screenshots);
    notify(`${title} saved to Vault.`);
  };

  const handleSaveReport = async () => {
    if (!conference) return;
    const report: SavedReport = {
      id: `rep-${Date.now()}`,
      title: `${conference.symbol} ${conference.timeframe} Council Report`,
      symbol: conference.symbol,
      timeframe: conference.timeframe,
      createdAt: new Date().toISOString(),
      verdict: conference.masterVerdict,
      agentAnalyses: conference.agentAnalyses,
    };
    const res = await fetch('/api/vault/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    });
    const data = await res.json();
    if (data.reports) setReports(data.reports);
    notify('9-Agent Council Report saved to Vault.');
  };

  const handleSelectAgent = useCallback((id: AgentId) => {
    setSelectedAgentId(id);
    setCameraPreset(id === 'master' ? 'master' : 'focus_selected');
  }, []);

  const handleCaptureReady = useCallback((fn: () => string | null) => {
    capture3DFnRef.current = fn;
  }, []);

  // Derive active trade lines for the chart (either Master Verdict or latest selected agent setup)
  const activeTradeForChart = useMemo(() => {
    if (mode === 'all9' && conference) {
      return {
        entry: conference.masterVerdict.entry,
        stopLoss: conference.masterVerdict.stopLoss,
        takeProfit1: conference.masterVerdict.takeProfit1,
        takeProfit2: conference.masterVerdict.takeProfit2,
        signal: conference.masterVerdict.signal,
      };
    }
    const msgs = memories[selectedAgentId] ?? [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (m.role === 'agent' && m.tradeSetup && m.signal) {
        return {
          entry: m.tradeSetup.entry,
          stopLoss: m.tradeSetup.stopLoss,
          takeProfit1: m.tradeSetup.takeProfit1,
          takeProfit2: m.tradeSetup.takeProfit2,
          signal: m.signal,
        };
      }
    }
    return null;
  }, [mode, conference, memories, selectedAgentId]);

  return (
    <div className="min-h-screen flex flex-col bg-[#070B12] text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="flex items-center justify-between gap-8 px-4 lg:px-6 h-14 border-b border-white/10 bg-[#090E17] shrink-0">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setCameraPreset('overview');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
        >
          TRADEX AI
        </a>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          <button
            type="button"
            onClick={() => setCameraPreset('overview')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Room Overview
          </button>
          <button
            type="button"
            onClick={() => handleSelectAgent('master')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Master AI
          </button>
          <button
            type="button"
            onClick={() => setMode(mode === 'all9' ? 'single' : 'all9')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            {mode === 'all9' ? 'Single Mode' : 'Council Mode'}
          </button>
          <button
            type="button"
            onClick={() => setVaultOpen(true)}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Vault ({reports.length + screenshots.length + recordings.length})
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (speakingAgentId) interruptVoice();
              else void runConference();
            }}
            disabled={isBusy && !speakingAgentId}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
          >
            {speakingAgentId ? 'Stop Briefing' : isBusy ? 'Running 9 Agents...' : 'All 9 Analyze'}
          </button>
        </div>
      </header>

      {/* Workspace Market & Room Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 lg:px-6 py-2.5 border-b border-white/10 bg-[#0B121E]">
        <div className="flex items-center gap-2 overflow-x-auto">
          <label htmlFor="market-select" className="text-xs text-slate-400 whitespace-nowrap">
            Global Market
          </label>
          <select
            id="market-select"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="px-3 py-1.5 text-xs font-mono bg-[#070B12] border border-white/15 rounded-lg text-slate-100 min-h-[36px] focus:outline-none focus:border-amber-400"
          >
            {GLOBAL_MARKETS.map((m) => (
              <option key={m.symbol} value={m.symbol}>
                {m.category} · {m.label} ({m.symbol})
              </option>
            ))}
          </select>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums ml-2">
            <span>{currentInstrument.category}</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-200 font-semibold">
              {snapshot ? snapshot.price.toFixed(currentInstrument.decimals) : 'Loading...'}
            </span>
            {snapshot && (
              <>
                <span aria-hidden="true">·</span>
                <span className={snapshot.changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  {snapshot.changePct >= 0 ? '+' : ''}
                  {snapshot.changePct}%
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCameraPreset('overview')}
            className={`px-2.5 py-1.5 text-xs rounded-lg border whitespace-nowrap min-h-[34px] flex items-center gap-1.5 ${
              cameraPreset === 'overview'
                ? 'bg-slate-800 border-amber-400/60 text-amber-300'
                : 'border-white/10 text-slate-400 hover:text-slate-100'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Room Cam</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const url = capture3DFnRef.current?.();
              if (url) void handleSaveScreenshot(url, '3D Conference Room');
              else setBannerError('3D screenshot unavailable right now.');
            }}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-white/10 text-slate-300 hover:text-amber-300 hover:border-amber-400/40 whitespace-nowrap min-h-[34px] flex items-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Snap 3D</span>
          </button>
          <button
            type="button"
            onClick={() => setVaultOpen(true)}
            className="md:hidden px-2.5 py-1.5 text-xs rounded-lg border border-white/10 text-slate-300 whitespace-nowrap min-h-[34px] flex items-center gap-1.5"
          >
            <FolderArchive className="w-3.5 h-3.5" />
            <span>Vault</span>
          </button>
          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={() => void install()}
              className="px-2.5 py-1.5 text-xs rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/30 whitespace-nowrap min-h-[34px] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setApkModalOpen(true)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-white/10 text-slate-300 hover:text-amber-300 hover:border-amber-400/40 whitespace-nowrap min-h-[34px] flex items-center gap-1.5"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>APK / Git</span>
          </button>
        </div>
      </div>

      {/* Offline Status Banner */}
      {!isOnline && (
        <div className="px-4 lg:px-6 pt-2">
          <div className="px-3.5 py-2 rounded-lg bg-amber-500/20 border border-amber-400/40 text-xs text-amber-200">
            Offline Mode — Cached interface active. Live markets and AI agents require network connectivity.
          </div>
        </div>
      )}

      {/* Inline Error / Toast Banners */}
      {(bannerError || toastMsg) && (
        <div className="px-4 lg:px-6 pt-2">
          {bannerError && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
              <span>{bannerError}</span>
              <button
                type="button"
                onClick={() => setBannerError(null)}
                className="font-mono text-rose-300 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          )}
          {toastMsg && !bannerError && (
            <div className="px-3.5 py-2 rounded-lg bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200">
              {toastMsg}
            </div>
          )}
        </div>
      )}

      {/* Main Responsive Workspace Grid */}
      <main className="flex-1 p-3 lg:p-4 pb-20 lg:pb-4 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 min-h-0">
        {/* Left Column: 3D Conference Room + Live SMC/ICT Market Chart */}
        <div className="lg:col-span-7 flex flex-col gap-3 lg:gap-4 min-h-0">
          <section
            className={`relative rounded-xl overflow-hidden border border-white/10 ${
              mobileTab === 'room' ? 'h-[58vh] lg:h-[440px]' : 'hidden lg:block lg:h-[440px]'
            }`}
          >
            <ConferenceRoom3D
              selectedAgentId={selectedAgentId}
              speakingAgentId={speakingAgentId}
              voiceAmplitude={voiceAmplitude}
              agentSignals={agentSignals}
              cameraPreset={cameraPreset}
              onSelectAgent={handleSelectAgent}
              onCaptureReady={handleCaptureReady}
            />
          </section>

          <section
            className={`${
              mobileTab === 'chart' ? 'h-[64vh] lg:flex-1' : 'hidden lg:flex lg:flex-1'
            } min-h-[320px] flex-col`}
          >
            <MarketChart
              snapshot={snapshot}
              loading={marketLoading}
              error={marketError}
              activeTrade={activeTradeForChart}
              masterVerdict={conference?.masterVerdict ?? null}
              alerts={alerts}
              decimals={currentInstrument.decimals}
              onRefresh={() => void fetchMarket()}
              onAddAlert={(targetPrice, condition) => {
                const newAlert: PriceAlert = {
                  id: `al-${Date.now()}`,
                  symbol,
                  targetPrice,
                  condition,
                  triggered: false,
                  createdAt: new Date().toISOString(),
                };
                void fetch('/api/alerts', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(newAlert),
                })
                  .then((r) => r.json())
                  .then((d) => {
                    if (d.alerts) setAlerts(d.alerts);
                    notify(`Price alert set at ${targetPrice}`);
                  });
              }}
              onDeleteAlert={(id) => {
                void fetch(`/api/alerts/${id}`, { method: 'DELETE' })
                  .then((r) => r.json())
                  .then((d) => {
                    if (d.alerts) setAlerts(d.alerts);
                  });
              }}
              onSaveChartScreenshot={(url) => void handleSaveScreenshot(url, `${symbol} Chart`)}
              onChangeTimeframe={(tf) => setTimeframe(tf)}
            />
          </section>
        </div>

        {/* Right Column: 9-Agent Private Comms, Voice Call & All-9 Council Panel */}
        <section
          className={`lg:col-span-5 flex flex-col min-h-0 ${
            mobileTab === 'comms' ? 'h-[72vh] lg:h-[calc(100vh-140px)]' : 'hidden lg:flex lg:h-[calc(100vh-140px)]'
          }`}
        >
          <AgentCommsPanel
            selectedAgentId={selectedAgentId}
            speakingAgentId={speakingAgentId}
            mode={mode}
            language={language}
            useNeuralTts={useNeuralTts}
            isBusy={isBusy}
            isListening={isListening}
            isRecording={isRecording}
            inVoiceCall={inVoiceCall}
            callSeconds={callSeconds}
            messages={memories[selectedAgentId] ?? []}
            conference={conference}
            decimals={currentInstrument.decimals}
            onSelectAgent={handleSelectAgent}
            onChangeMode={setMode}
            onChangeLanguage={setLanguage}
            onToggleNeuralTts={() => setUseNeuralTts((v) => !v)}
            onSendMessage={(txt) => void handleSendMessage(txt)}
            onToggleListening={handleToggleListening}
            onToggleVoiceCall={handleToggleVoiceCall}
            onToggleRecording={() => void handleToggleRecording()}
            onInterruptVoice={interruptVoice}
            onReplayAgentBrief={(id, txt) => void speakForAgent(id, txt)}
            onSaveReport={() => void handleSaveReport()}
            onClearMemory={(id) => {
              void fetch(`/api/memory/${id}`, { method: 'DELETE' }).then(() => {
                setMemories((prev) => ({ ...prev, [id]: [] }));
                notify(`Cleared permanent memory for Agent #${id === 'master' ? 'Master' : id}.`);
              });
            }}
          />
        </section>
      </main>

      {/* Mobile Android Thumb-Zone Bottom Navigation (Hidden on Desktop, <= 15% height) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#090E17]/95 border-t border-white/10 grid grid-cols-3">
        <button
          type="button"
          onClick={() => setMobileTab('room')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            mobileTab === 'room' ? 'text-amber-400' : 'text-slate-400'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>3D Room</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('chart')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            mobileTab === 'chart' ? 'text-amber-400' : 'text-slate-400'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Live Chart</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('comms')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            mobileTab === 'comms' ? 'text-amber-400' : 'text-slate-400'
          }`}
        >
          {speakingAgentId ? (
            <Radio className="w-4 h-4 text-emerald-400" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          <span>9 Agents</span>
        </button>
      </nav>

      {/* Permanent Vault Modal */}
      <VaultModal
        open={vaultOpen}
        reports={reports}
        screenshots={screenshots}
        recordings={recordings}
        onClose={() => setVaultOpen(false)}
        onDeleteReport={(id) => {
          void fetch(`/api/vault/reports/${id}`, { method: 'DELETE' })
            .then((r) => r.json())
            .then((d) => d.reports && setReports(d.reports));
        }}
        onDeleteScreenshot={(id) => {
          void fetch(`/api/vault/screenshots/${id}`, { method: 'DELETE' })
            .then((r) => r.json())
            .then((d) => d.screenshots && setScreenshots(d.screenshots));
        }}
        onDeleteRecording={(id) => {
          void fetch(`/api/vault/recordings/${id}`, { method: 'DELETE' })
            .then((r) => r.json())
            .then((d) => d.recordings && setRecordings(d.recordings));
        }}
      />

      <AndroidApkGitModal
        open={apkModalOpen}
        onClose={() => setApkModalOpen(false)}
      />
    </div>
  );
}
