import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  Square,
  Trash2,
  Users,
  Volume2,
} from 'lucide-react';
import {
  AGENTS,
  type AgentId,
  type ChatMessage,
  type ConferenceResult,
  type LanguageMode,
} from '../types/tradex.ts';

interface AgentCommsPanelProps {
  selectedAgentId: AgentId;
  speakingAgentId: AgentId | null;
  mode: 'single' | 'all9';
  language: LanguageMode;
  useNeuralTts: boolean;
  isBusy: boolean;
  isListening: boolean;
  isRecording: boolean;
  inVoiceCall: boolean;
  callSeconds: number;
  messages: ChatMessage[];
  conference: ConferenceResult | null;
  decimals: number;
  onSelectAgent: (id: AgentId) => void;
  onChangeMode: (mode: 'single' | 'all9') => void;
  onChangeLanguage: (lang: LanguageMode) => void;
  onToggleNeuralTts: () => void;
  onSendMessage: (text: string) => void;
  onToggleListening: () => void;
  onToggleVoiceCall: () => void;
  onToggleRecording: () => void;
  onInterruptVoice: () => void;
  onReplayAgentBrief: (agentId: AgentId, text: string) => void;
  onSaveReport: () => void;
  onClearMemory: (agentId: AgentId) => void;
}

export const AgentCommsPanel: React.FC<AgentCommsPanelProps> = ({
  selectedAgentId,
  speakingAgentId,
  mode,
  language,
  useNeuralTts,
  isBusy,
  isListening,
  isRecording,
  inVoiceCall,
  callSeconds,
  messages,
  conference,
  decimals,
  onSelectAgent,
  onChangeMode,
  onChangeLanguage,
  onToggleNeuralTts,
  onSendMessage,
  onToggleListening,
  onToggleVoiceCall,
  onToggleRecording,
  onInterruptVoice,
  onReplayAgentBrief,
  onSaveReport,
  onClearMemory,
}) => {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const selectedAgent = AGENTS.find((a) => a.id === selectedAgentId) ?? AGENTS[0];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, conference, mode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isBusy) return;
    onSendMessage(input.trim());
    setInput('');
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="flex flex-col h-full bg-[#0B121E] border border-white/10 rounded-xl overflow-hidden">
      {/* Mode & Language Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 border-b border-white/10 bg-[#0F172A]">
        <div className="flex items-center bg-[#070B12] p-1 rounded-lg border border-white/10">
          <button
            type="button"
            onClick={() => onChangeMode('single')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
              mode === 'single'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Single Agent
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('all9')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 min-h-[34px] ${
              mode === 'all9'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>All 9 Mode</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value as LanguageMode)}
            aria-label="Language selection"
            className="px-2.5 py-1.5 text-xs bg-[#070B12] border border-white/10 rounded-lg text-slate-200 min-h-[34px] focus:outline-none focus:border-amber-400"
          >
            <option value="auto">Auto (EN/HI)</option>
            <option value="en">English</option>
            <option value="hi">Hindi / Hinglish</option>
          </select>

          <button
            type="button"
            onClick={onToggleNeuralTts}
            className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
              useNeuralTts
                ? 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                : 'bg-[#070B12] border-white/10 text-slate-400 hover:text-slate-200'
            }`}
            title="Toggle Gemini Neural TTS vs Fast System Voice"
          >
            {useNeuralTts ? 'Neural Voice' : 'Fast Voice'}
          </button>
        </div>
      </div>

      {/* Permanent Agent Switcher Bar (1-9 + Master) */}
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-white/10 bg-[#090E17] overflow-x-auto">
        {AGENTS.map((ag) => {
          const active = selectedAgentId === ag.id;
          const speaking = speakingAgentId === ag.id;
          return (
            <button
              key={ag.id}
              type="button"
              onClick={() => onSelectAgent(ag.id)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                speaking
                  ? 'bg-amber-500 text-slate-950 border-amber-300 font-bold'
                  : active
                    ? 'bg-slate-800 text-amber-300 border-amber-400/70 font-semibold'
                    : 'bg-[#0D1420] text-slate-400 border-white/10 hover:text-slate-100'
              }`}
              title={`${ag.name} — ${ag.role}`}
            >
              {ag.number === 0 ? 'MASTER' : `#${ag.number} ${ag.name}`}
            </button>
          );
        })}
      </div>

      {/* Active Agent Identity + Private Voice Call & Recording Controls */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 bg-[#0D1420]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-display font-semibold text-sm text-slate-100 truncate">
              {selectedAgent.number === 0 ? 'MASTER' : `#${selectedAgent.number}`} {selectedAgent.name}
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-400 truncate">{selectedAgent.role}</span>
          </div>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">{selectedAgent.specialty}</p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {speakingAgentId && (
            <button
              type="button"
              onClick={onInterruptVoice}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-rose-500/20 border border-rose-400/50 text-rose-300 hover:bg-rose-500/30 flex items-center gap-1 min-h-[36px] whitespace-nowrap"
              title="Interrupt & Stop Speaking"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleVoiceCall}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 min-h-[36px] whitespace-nowrap transition-colors ${
              inVoiceCall
                ? 'bg-emerald-500 text-slate-950 border-emerald-300 font-semibold'
                : 'bg-[#070B12] border-white/10 text-slate-200 hover:border-emerald-400/50'
            }`}
            title="Private 1-on-1 Voice Call with Selected Agent"
          >
            {inVoiceCall ? <PhoneOff className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
            <span>{inVoiceCall ? formatTimer(callSeconds) : 'Call'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleRecording}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1 min-h-[36px] whitespace-nowrap ${
              isRecording
                ? 'bg-rose-600 text-white border-rose-400'
                : 'bg-[#070B12] border-white/10 text-slate-300 hover:border-amber-400/50'
            }`}
            title="Authorized Voice Recording"
          >
            <span className={`w-2 h-2 rounded-full ${isRecording ? 'bg-white' : 'bg-rose-500'}`} />
            <span>{isRecording ? 'Save Rec' : 'Rec'}</span>
          </button>

          {mode === 'single' && (
            <button
              type="button"
              onClick={() => onClearMemory(selectedAgentId)}
              className="p-2 rounded-lg border border-white/10 text-slate-400 hover:text-rose-400 min-h-[36px] min-w-[36px] flex items-center justify-center"
              title="Clear This Agent's Permanent Memory"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Feed: Single Agent Memory Chat OR All-9 Conference Briefing */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3 min-h-[220px]">
        {mode === 'all9' ? (
          conference ? (
            <div className="space-y-3">
              {/* Master AI Final Decision Card */}
              <div className="p-3.5 rounded-xl bg-[#111A2B] border border-amber-400/35">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-semibold text-sm text-amber-300">
                      Master AI Verdict · AURELIUS
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      {conference.symbol} {conference.timeframe}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                        conference.masterVerdict.signal === 'BUY'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : conference.masterVerdict.signal === 'SELL'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {conference.masterVerdict.signal} · {conference.masterVerdict.confidence}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onReplayAgentBrief('master', conference.masterVerdict.spokenScript)
                      }
                      className="p-1.5 rounded-lg border border-white/10 text-slate-300 hover:text-amber-300"
                      title="Play Master AI Voice Briefing"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onSaveReport}
                      className="px-2.5 py-1 text-xs font-medium rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center gap-1"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Save Report</span>
                    </button>
                  </div>
                </div>

                <p className="mt-2 text-xs text-slate-200 leading-relaxed">
                  {conference.masterVerdict.executiveSummary}
                </p>

                <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono tabular-nums pt-2.5 border-t border-white/10">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Entry</span>
                    <span className="text-slate-100">{conference.masterVerdict.entry.toFixed(decimals)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Stop Loss</span>
                    <span className="text-rose-400">{conference.masterVerdict.stopLoss.toFixed(decimals)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">TP 1</span>
                    <span className="text-emerald-400">{conference.masterVerdict.takeProfit1.toFixed(decimals)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">TP 2</span>
                    <span className="text-emerald-300">{conference.masterVerdict.takeProfit2.toFixed(decimals)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Votes (B/S/W)</span>
                    <span className="text-sky-300">
                      {conference.masterVerdict.voteSplit.buy}/{conference.masterVerdict.voteSplit.sell}/
                      {conference.masterVerdict.voteSplit.wait}
                    </span>
                  </div>
                </div>
              </div>

              {/* All 9 Agent Desk Breakdown */}
              <div className="space-y-2">
                {conference.agentAnalyses.map((a) => {
                  const isTalking = speakingAgentId === a.agentId;
                  return (
                    <div
                      key={a.agentId}
                      className={`p-3 rounded-xl border transition-colors ${
                        isTalking
                          ? 'bg-amber-500/10 border-amber-400/60'
                          : 'bg-[#090E17] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectAgent(a.agentId)}
                          className="text-left text-xs font-medium text-slate-100 hover:text-amber-300"
                        >
                          <span className="font-mono text-amber-400 mr-1.5">#{a.agentNumber}</span>
                          <span className="font-semibold">{a.agentName}</span>
                          <span className="text-slate-500 mx-1.5">·</span>
                          <span className="text-slate-400">{a.agentRole}</span>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-mono text-xs font-semibold ${
                              a.signal === 'BUY'
                                ? 'text-emerald-400'
                                : a.signal === 'SELL'
                                  ? 'text-rose-400'
                                  : 'text-amber-300'
                            }`}
                          >
                            {a.signal} {a.confidence}%
                          </span>
                          <button
                            type="button"
                            onClick={() => onReplayAgentBrief(a.agentId, a.spokenScript)}
                            className="p-1.5 rounded border border-white/10 text-slate-300 hover:text-amber-300"
                            title="Speak Agent Finding"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">{a.reasoning}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-400">
                        <span>E: {a.entry.toFixed(decimals)}</span>
                        <span>SL: {a.stopLoss.toFixed(decimals)}</span>
                        <span>TP1: {a.takeProfit1.toFixed(decimals)}</span>
                        <span>R:R {a.riskReward}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4">
              <p className="font-display text-base font-semibold text-slate-200">
                All-9 Conference Ready
              </p>
              <p className="mt-1 text-xs text-slate-400 max-w-sm leading-relaxed">
                Send one text or voice command below (or tap &ldquo;All 9 Analyze&rdquo;) to activate all 9 AI agents simultaneously, hear sequential voice briefings, and get Master AI&apos;s final verdict.
              </p>
            </div>
          )
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4">
            <p className="font-display text-base font-semibold text-slate-200">
              Private Channel · {selectedAgent.number === 0 ? 'Master' : `Agent #${selectedAgent.number}`} {selectedAgent.name}
            </p>
            <p className="mt-1 text-xs text-slate-400 max-w-sm leading-relaxed">
              Ask in English, Hindi, or Hinglish. Every agent maintains its own permanent memory, live market awareness, and voice personality.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                  m.role === 'user'
                    ? 'bg-amber-500/15 border-amber-400/30 text-slate-100'
                    : 'bg-[#090E17] border-white/10 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-1 text-[11px] text-slate-400">
                  <span className="font-medium">
                    {m.role === 'user'
                      ? 'You'
                      : `${selectedAgent.number === 0 ? 'MASTER' : `#${selectedAgent.number}`} ${selectedAgent.name}`}
                  </span>
                  {m.role === 'agent' && (
                    <button
                      type="button"
                      onClick={() => onReplayAgentBrief(m.agentId, m.content)}
                      className="text-slate-400 hover:text-amber-300"
                      title="Speak Message"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="whitespace-pre-wrap">{m.content}</p>
                {m.tradeSetup && (
                  <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
                    <span
                      className={`font-bold ${
                        m.signal === 'BUY'
                          ? 'text-emerald-400'
                          : m.signal === 'SELL'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                      }`}
                    >
                      {m.signal} ({m.tradeSetup.confidence}%)
                    </span>
                    <span className="text-slate-300">E {m.tradeSetup.entry.toFixed(decimals)}</span>
                    <span className="text-rose-400">SL {m.tradeSetup.stopLoss.toFixed(decimals)}</span>
                    <span className="text-emerald-400">TP1 {m.tradeSetup.takeProfit1.toFixed(decimals)}</span>
                    <span className="text-sky-300">R:R {m.tradeSetup.riskReward}</span>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Chat & Voice Command Bar */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 p-2.5 border-t border-white/10 bg-[#0F172A]"
      >
        <button
          type="button"
          onClick={onToggleListening}
          className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
            isListening
              ? 'bg-rose-500 text-white border-rose-400'
              : 'bg-[#070B12] border-white/10 text-slate-300 hover:border-amber-400/50 hover:text-amber-300'
          }`}
          title="Voice Command (Say 'Agent 1'..'Agent 9', 'All 9', or ask in Hindi/English)"
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            mode === 'all9'
              ? 'Command all 9 agents (e.g., Full SMC & liquidity check)...'
              : `Message #${selectedAgent.number === 0 ? 'Master' : selectedAgent.number} ${selectedAgent.name} in EN/HI...`
          }
          className="flex-1 min-h-[44px] px-3.5 text-sm bg-[#070B12] border border-white/10 rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
        />

        <button
          type="submit"
          disabled={isBusy || !input.trim()}
          className="min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 font-semibold text-xs flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Send className="w-4 h-4" />
          <span>{isBusy ? 'Analyzing...' : 'Send'}</span>
        </button>
      </form>
    </div>
  );
};
