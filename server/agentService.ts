import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  AGENTS,
  type AgentId,
  type AgentProfile,
  type AgentTradeAnalysis,
  type ChatMessage,
  type ConferenceResult,
  type LanguageMode,
  type MarketSnapshot,
  type MasterVerdict,
  type SignalAction,
} from '../src/types/tradex.ts';
import { appendAgentMessage, getAgentMemory } from './memoryStore.ts';

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTtsClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getAgentProfile(agentId: AgentId): AgentProfile {
  return AGENTS.find((a) => a.id === agentId) ?? AGENTS[0];
}

function formatMarketContext(snapshot: MarketSnapshot): string {
  const smcDesc = snapshot.smcZones
    .map((z) => `${z.label} [${z.bottom.toFixed(4)} - ${z.top.toFixed(4)}]`)
    .join('; ');
  const structDesc = snapshot.structureEvents
    .map((e) => `${e.type} @ ${e.price.toFixed(4)}`)
    .join(', ');
  const recentCandles = snapshot.candles
    .slice(-12)
    .map(
      (c) =>
        `O:${c.open.toFixed(4)} H:${c.high.toFixed(4)} L:${c.low.toFixed(4)} C:${c.close.toFixed(4)}`,
    )
    .join(' | ');

  return [
    `Symbol: ${snapshot.symbol} | Timeframe: ${snapshot.timeframe} | Source: ${snapshot.source}`,
    `Live Price: ${snapshot.price} | 24-Bar Change: ${snapshot.changePct}% | High: ${snapshot.high24} | Low: ${snapshot.low24}`,
    `Indicators: RSI(14)=${snapshot.rsi14}, EMA20=${snapshot.ema20.toFixed(4)}, EMA50=${snapshot.ema50.toFixed(4)}, EMA200=${snapshot.ema200.toFixed(4)}, ATR(14)=${snapshot.atr14.toFixed(4)} (${snapshot.volatilityPct}%)`,
    `Trend Bias: ${snapshot.trendBias} | Liquidity: ${snapshot.liquiditySummary}`,
    `SMC/ICT Zones: ${smcDesc || 'None detected in current window'}`,
    `Structure Events: ${structDesc || 'Consolidation'}`,
    `Last 12 Candles: ${recentCandles}`,
  ].join('\n');
}

function languageInstruction(language: LanguageMode, userPrompt: string): string {
  if (language === 'hi') {
    return 'Respond in natural conversational Hindi (Devanagari or clean Hinglish trading terms like Entry, Stop Loss, Target, Liquidity, Order Block so it sounds crisp in voice and text).';
  }
  if (language === 'en') {
    return 'Respond in crisp, institutional English.';
  }
  return `Match the user's language seamlessly (if the user wrote in Hindi or Hinglish, reply in natural Hindi/Hinglish; if English or another language, reply in that same language). User input sample: "${userPrompt.slice(0, 80)}"`;
}

export async function runSingleAgentChat(params: {
  agentId: AgentId;
  message: string;
  language: LanguageMode;
  marketSnapshot: MarketSnapshot;
}): Promise<{ reply: ChatMessage; memory: ChatMessage[] }> {
  const { agentId, message, language, marketSnapshot } = params;
  const agent = getAgentProfile(agentId);
  const ai = getAiClient();

  const userMsg: ChatMessage = {
    id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: 'user',
    agentId,
    content: message,
    timestamp: new Date().toISOString(),
  };
  appendAgentMessage(agentId, userMsg);

  const history = getAgentMemory(agentId).slice(-12);
  const historyTranscript = history
    .map((m) => `${m.role === 'user' ? 'Trader' : agent.name}: ${m.content}`)
    .join('\n');

  const systemInstruction = [
    `You are Agent ${agent.number === 0 ? 'Master' : `#${agent.number}`} (${agent.name}), the ${agent.role} of TRADEX AI.`,
    `Core Specialty: ${agent.specialty}.`,
    `Personality: ${agent.personality}`,
    languageInstruction(language, message),
    `Always ground your response in the live market telemetry below. Provide concrete price levels (Entry, Stop Loss, TP1, TP2) whenever discussing a trade idea, and explain the SMC/ICT/technical logic clearly in 2-4 sharp paragraphs or concise spoken sentences.`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `LIVE MARKET TELEMETRY:\n${formatMarketContext(marketSnapshot)}`,
      `PERMANENT AGENT MEMORY (Recent Turns):\n${historyTranscript}`,
      `CURRENT TRADER MESSAGE:\n${message}`,
    ].join('\n\n'),
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          replyText: {
            type: Type.STRING,
            description: 'The complete, natural reply to show in chat and read aloud cleanly.',
          },
          signal: {
            type: Type.STRING,
            description: 'BUY, SELL, or WAIT based on current market view.',
          },
          entry: { type: Type.NUMBER },
          stopLoss: { type: Type.NUMBER },
          takeProfit1: { type: Type.NUMBER },
          takeProfit2: { type: Type.NUMBER },
          confidence: { type: Type.NUMBER, description: '0-100 confidence score' },
          riskReward: { type: Type.STRING, description: 'e.g. 1:2.5' },
        },
        required: ['replyText', 'signal', 'entry', 'stopLoss', 'takeProfit1', 'takeProfit2', 'confidence', 'riskReward'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    replyText?: string;
    signal?: string;
    entry?: number;
    stopLoss?: number;
    takeProfit1?: number;
    takeProfit2?: number;
    confidence?: number;
    riskReward?: string;
  };

  const normalizedSignal: SignalAction =
    parsed.signal === 'BUY' || parsed.signal === 'SELL' ? parsed.signal : 'WAIT';

  const agentMsg: ChatMessage = {
    id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: 'agent',
    agentId,
    content: parsed.replyText || 'Analysis complete.',
    timestamp: new Date().toISOString(),
    signal: normalizedSignal,
    tradeSetup: {
      entry: Number(parsed.entry ?? marketSnapshot.price),
      stopLoss: Number(parsed.stopLoss ?? marketSnapshot.price),
      takeProfit1: Number(parsed.takeProfit1 ?? marketSnapshot.price),
      takeProfit2: Number(parsed.takeProfit2 ?? marketSnapshot.price),
      confidence: Math.min(100, Math.max(0, Number(parsed.confidence ?? 65))),
      riskReward: parsed.riskReward || '1:2.0',
    },
  };

  const updatedMemory = appendAgentMessage(agentId, agentMsg);
  return { reply: agentMsg, memory: updatedMemory };
}

async function analyzeSingleDeskInConference(
  ai: GoogleGenAI,
  agent: AgentProfile,
  prompt: string,
  language: LanguageMode,
  marketSnapshot: MarketSnapshot,
): Promise<AgentTradeAnalysis> {
  const recentMem = getAgentMemory(agent.id)
    .slice(-4)
    .map((m) => `${m.role}: ${m.content.slice(0, 140)}`)
    .join(' | ');

  const marketCtx = formatMarketContext(marketSnapshot);

  const systemInstruction = [
    `You are Agent #${agent.number} (${agent.name}), ${agent.role} at TRADEX AI.`,
    `Specialty: ${agent.specialty}. Personality: ${agent.personality}.`,
    languageInstruction(language, prompt),
    `Analyze the live market strictly from your own specialized domain perspective. Produce an independent BUY, SELL, or WAIT call with exact realistic prices anchored around the live price (${marketSnapshot.price}) and ATR (${marketSnapshot.atr14.toFixed(4)}).`,
    `Keep "spokenScript" concise (1-2 natural spoken sentences, max 35 words) so all 9 agents can brief the trader sequentially in voice without dragging.`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `TRADER CONFERENCE COMMAND: "${prompt}"`,
      `LIVE MARKET TELEMETRY:\n${marketCtx}`,
      recentMem ? `YOUR RECENT MEMORY CONTEXT: ${recentMem}` : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          signal: { type: Type.STRING, description: 'BUY, SELL, or WAIT' },
          confidence: { type: Type.NUMBER, description: 'Integer 0 to 100' },
          entry: { type: Type.NUMBER },
          stopLoss: { type: Type.NUMBER },
          takeProfit1: { type: Type.NUMBER },
          takeProfit2: { type: Type.NUMBER },
          riskReward: { type: Type.STRING },
          keyFinding: { type: Type.STRING, description: 'Short 6-12 word domain finding' },
          spokenScript: { type: Type.STRING, description: '1-2 concise sentences for voice briefing' },
          reasoning: { type: Type.STRING, description: '2-3 sentences explaining technical/quantitative logic' },
        },
        required: [
          'signal',
          'confidence',
          'entry',
          'stopLoss',
          'takeProfit1',
          'takeProfit2',
          'riskReward',
          'keyFinding',
          'spokenScript',
          'reasoning',
        ],
      },
    },
  });

  const data = JSON.parse((response.text ?? '{}').trim()) as Partial<AgentTradeAnalysis>;
  const sig: SignalAction = data.signal === 'BUY' || data.signal === 'SELL' ? data.signal : 'WAIT';

  const analysis: AgentTradeAnalysis = {
    agentId: agent.id,
    agentNumber: agent.number,
    agentName: agent.name,
    agentRole: agent.role,
    signal: sig,
    confidence: Math.min(100, Math.max(0, Math.round(Number(data.confidence ?? 65)))),
    entry: Number(data.entry ?? marketSnapshot.price),
    stopLoss: Number(data.stopLoss ?? marketSnapshot.price),
    takeProfit1: Number(data.takeProfit1 ?? marketSnapshot.price),
    takeProfit2: Number(data.takeProfit2 ?? marketSnapshot.price),
    riskReward: data.riskReward || '1:2.0',
    keyFinding: data.keyFinding || `${agent.name} evaluated ${marketSnapshot.symbol}`,
    spokenScript: data.spokenScript || `${agent.name} signals ${sig} on ${marketSnapshot.symbol}.`,
    reasoning: data.reasoning || 'Evaluated using live market telemetry.',
  };

  // Persist into this agent's permanent memory
  appendAgentMessage(agent.id, {
    id: `conf-${agent.id}-${Date.now()}`,
    role: 'agent',
    agentId: agent.id,
    content: `[Conference ${marketSnapshot.symbol} ${marketSnapshot.timeframe}] ${analysis.signal} (${analysis.confidence}%) — ${analysis.reasoning}`,
    timestamp: new Date().toISOString(),
    signal: analysis.signal,
    tradeSetup: {
      entry: analysis.entry,
      stopLoss: analysis.stopLoss,
      takeProfit1: analysis.takeProfit1,
      takeProfit2: analysis.takeProfit2,
      confidence: analysis.confidence,
      riskReward: analysis.riskReward,
    },
  });

  return analysis;
}

export async function runAllNineConference(params: {
  prompt: string;
  language: LanguageMode;
  marketSnapshot: MarketSnapshot;
}): Promise<ConferenceResult> {
  const { prompt, language, marketSnapshot } = params;
  const ai = getAiClient();
  const numberedAgents = AGENTS.filter((a) => a.id !== 'master');
  const masterProfile = getAgentProfile('master');

  // Execute all 9 independent agents simultaneously
  const agentAnalyses = await Promise.all(
    numberedAgents.map((agent) =>
      analyzeSingleDeskInConference(ai, agent, prompt, language, marketSnapshot),
    ),
  );

  const voteSplit = agentAnalyses.reduce(
    (acc, a) => {
      if (a.signal === 'BUY') acc.buy += 1;
      else if (a.signal === 'SELL') acc.sell += 1;
      else acc.wait += 1;
      return acc;
    },
    { buy: 0, sell: 0, wait: 0 },
  );

  const digest = agentAnalyses
    .map(
      (a) =>
        `Agent #${a.agentNumber} ${a.agentName} (${a.agentRole}): ${a.signal} (${a.confidence}%), Entry ${a.entry}, SL ${a.stopLoss}, TP1 ${a.takeProfit1}, Finding: ${a.keyFinding}`,
    )
    .join('\n');

  const masterInstruction = [
    `You are ${masterProfile.name}, the Sovereign Master AI sitting at the center of the 9-agent TRADEX AI conference room.`,
    languageInstruction(language, prompt),
    `Synthesize the 9 independent agent reports below alongside the live market data. Deliver the final decisive BUY, SELL, or WAIT execution verdict with precise Entry, Stop Loss, TP1, TP2, Risk/Reward, bullish/bearish probability %, a crisp 2-3 sentence spokenScript for voice delivery, and an executiveSummary.`,
  ].join('\n');

  const masterResp = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `TRADER COMMAND: "${prompt}"`,
      `LIVE MARKET (${marketSnapshot.symbol} ${marketSnapshot.timeframe}): Price=${marketSnapshot.price}, Trend=${marketSnapshot.trendBias}, RSI=${marketSnapshot.rsi14}, ATR=${marketSnapshot.atr14.toFixed(4)}, ${marketSnapshot.liquiditySummary}`,
      `ALL 9 AGENT REPORTS:\n${digest}`,
    ].join('\n\n'),
    config: {
      systemInstruction: masterInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          signal: { type: Type.STRING, description: 'BUY, SELL, or WAIT' },
          confidence: { type: Type.NUMBER },
          probabilityBull: { type: Type.NUMBER },
          probabilityBear: { type: Type.NUMBER },
          entry: { type: Type.NUMBER },
          stopLoss: { type: Type.NUMBER },
          takeProfit1: { type: Type.NUMBER },
          takeProfit2: { type: Type.NUMBER },
          riskReward: { type: Type.STRING },
          spokenScript: { type: Type.STRING },
          executiveSummary: { type: Type.STRING },
        },
        required: [
          'signal',
          'confidence',
          'probabilityBull',
          'probabilityBear',
          'entry',
          'stopLoss',
          'takeProfit1',
          'takeProfit2',
          'riskReward',
          'spokenScript',
          'executiveSummary',
        ],
      },
    },
  });

  const mData = JSON.parse((masterResp.text ?? '{}').trim()) as Partial<MasterVerdict>;
  const masterSig: SignalAction =
    mData.signal === 'BUY' || mData.signal === 'SELL' ? mData.signal : 'WAIT';

  const masterVerdict: MasterVerdict = {
    signal: masterSig,
    confidence: Math.min(100, Math.max(0, Math.round(Number(mData.confidence ?? 72)))),
    probabilityBull: Math.min(100, Math.max(0, Math.round(Number(mData.probabilityBull ?? 50)))),
    probabilityBear: Math.min(100, Math.max(0, Math.round(Number(mData.probabilityBear ?? 50)))),
    entry: Number(mData.entry ?? marketSnapshot.price),
    stopLoss: Number(mData.stopLoss ?? marketSnapshot.price),
    takeProfit1: Number(mData.takeProfit1 ?? marketSnapshot.price),
    takeProfit2: Number(mData.takeProfit2 ?? marketSnapshot.price),
    riskReward: mData.riskReward || '1:2.4',
    voteSplit,
    spokenScript: mData.spokenScript || `Final Master Verdict is ${masterSig}.`,
    executiveSummary: mData.executiveSummary || 'Council consensus finalized.',
  };

  // Persist Master verdict in Master AI permanent memory
  appendAgentMessage('master', {
    id: `conf-master-${Date.now()}`,
    role: 'agent',
    agentId: 'master',
    content: `[Master Verdict ${marketSnapshot.symbol} ${marketSnapshot.timeframe}] ${masterVerdict.signal} (${masterVerdict.confidence}% | Votes B:${voteSplit.buy} S:${voteSplit.sell} W:${voteSplit.wait}) — ${masterVerdict.executiveSummary}`,
    timestamp: new Date().toISOString(),
    signal: masterVerdict.signal,
    tradeSetup: {
      entry: masterVerdict.entry,
      stopLoss: masterVerdict.stopLoss,
      takeProfit1: masterVerdict.takeProfit1,
      takeProfit2: masterVerdict.takeProfit2,
      confidence: masterVerdict.confidence,
      riskReward: masterVerdict.riskReward,
    },
  });

  const { candles: _omitted, ...snapshotSummary } = marketSnapshot;

  return {
    id: `conf-${Date.now()}`,
    symbol: marketSnapshot.symbol,
    timeframe: marketSnapshot.timeframe,
    prompt,
    language,
    createdAt: new Date().toISOString(),
    marketSnapshot: snapshotSummary,
    agentAnalyses,
    masterVerdict,
  };
}

export async function synthesizeAgentSpeech(params: {
  text: string;
  voiceName: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  style: string;
}): Promise<string> {
  const ttsAi = getTtsClient();
  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: params.text,
            speechMetadata: {
              style: params.style,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: params.voiceName },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('TTS model returned empty audio payload.');
  }
  return base64Audio;
}
