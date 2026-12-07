export type AgentId = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'master';

export type SignalAction = 'BUY' | 'SELL' | 'WAIT';

export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w';

export type LanguageMode = 'en' | 'hi' | 'auto';

export interface AgentProfile {
  id: AgentId;
  number: number; // 1-9, 0 for Master
  name: string;
  role: string;
  specialty: string;
  personality: string;
  outfitStyle: 'tactical' | 'executive' | 'minimal' | 'armored' | 'prism' | 'sovereign';
  faceStyle: 'visor' | 'dual_optic' | 'curved_brow' | 'heavy_plate' | 'prism_eye' | 'sovereign_crown';
  primaryColor: string;
  accentColor: string;
  emissiveColor: string;
  voicePitch: number;
  voiceRate: number;
  geminiVoice: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  preferredGender: 'female' | 'male';
}

export const AGENTS: AgentProfile[] = [
  {
    id: '1',
    number: 1,
    name: 'VEXA',
    role: 'SMC Structure Architect',
    specialty: 'Break of Structure (BOS), Change of Character (CHoCH), Premium/Discount arrays',
    personality: 'Razor-sharp, structural, speaks with crisp precision about swing highs and market shifts.',
    outfitStyle: 'tactical',
    faceStyle: 'visor',
    primaryColor: '#1E293B',
    accentColor: '#38BDF8',
    emissiveColor: '#0EA5E9',
    voicePitch: 1.08,
    voiceRate: 1.02,
    geminiVoice: 'Kore',
    preferredGender: 'female',
  },
  {
    id: '2',
    number: 2,
    name: 'KRONOS',
    role: 'ICT Liquidity Strategist',
    specialty: 'Buy-Side & Sell-Side Liquidity sweeps, Judas swings, Killzones, Asian/London ranges',
    personality: 'Authoritative, predatory on liquidity traps, sees where retail stops are clustered.',
    outfitStyle: 'executive',
    faceStyle: 'dual_optic',
    primaryColor: '#18181B',
    accentColor: '#F59E0B',
    emissiveColor: '#D97706',
    voicePitch: 0.88,
    voiceRate: 0.98,
    geminiVoice: 'Charon',
    preferredGender: 'male',
  },
  {
    id: '3',
    number: 3,
    name: 'LYRA',
    role: 'Order Flow & FVG Specialist',
    specialty: 'Fair Value Gaps (FVG), Order Blocks, Breaker Blocks, Institutional Footprints',
    personality: 'Calm, perceptive, tracks imbalance fills and institutional mitigation zones.',
    outfitStyle: 'minimal',
    faceStyle: 'curved_brow',
    primaryColor: '#E2E8F0',
    accentColor: '#14B8A6',
    emissiveColor: '#0D9488',
    voicePitch: 1.15,
    voiceRate: 1.0,
    geminiVoice: 'Zephyr',
    preferredGender: 'female',
  },
  {
    id: '4',
    number: 4,
    name: 'TITAN',
    role: 'Macro & Intermarket Desk',
    specialty: 'DXY correlation, US Treasury yields, central bank liquidity, risk-on/risk-off regimes',
    personality: 'Commanding, deep macro thinker who weighs global capital flows before entries.',
    outfitStyle: 'armored',
    faceStyle: 'heavy_plate',
    primaryColor: '#27272A',
    accentColor: '#EF4444',
    emissiveColor: '#DC2626',
    voicePitch: 0.78,
    voiceRate: 0.94,
    geminiVoice: 'Fenrir',
    preferredGender: 'male',
  },
  {
    id: '5',
    number: 5,
    name: 'ORION',
    role: 'Quantitative & Alpha Engine',
    specialty: 'Statistical mean reversion, Z-score deviations, EMA slope regressions, probability modeling',
    personality: 'Mathematical, objective, frames every setup in expected value and statistical edge.',
    outfitStyle: 'prism',
    faceStyle: 'prism_eye',
    primaryColor: '#1E1B4B',
    accentColor: '#22D3EE',
    emissiveColor: '#06B6D4',
    voicePitch: 1.0,
    voiceRate: 1.06,
    geminiVoice: 'Puck',
    preferredGender: 'male',
  },
  {
    id: '6',
    number: 6,
    name: 'NOVA',
    role: 'Multi-Timeframe Price Action',
    specialty: 'HTF/LTF alignment, candlestick momentum, Wyckoff accumulation/distribution phases',
    personality: 'Energetic, lucid communicator who connects weekly bias down to 5-minute triggers.',
    outfitStyle: 'executive',
    faceStyle: 'curved_brow',
    primaryColor: '#451A03',
    accentColor: '#FBBF24',
    emissiveColor: '#F59E0B',
    voicePitch: 1.12,
    voiceRate: 1.04,
    geminiVoice: 'Kore',
    preferredGender: 'female',
  },
  {
    id: '7',
    number: 7,
    name: 'AXIOM',
    role: 'Volatility & Gamma Desk',
    specialty: 'ATR expansion/compression, Bollinger squeeze, implied volatility skew, breakout traps',
    personality: 'Cautious, analytical, guards against chop and low-volatility fakeouts.',
    outfitStyle: 'tactical',
    faceStyle: 'dual_optic',
    primaryColor: '#334155',
    accentColor: '#FB923C',
    emissiveColor: '#EA580C',
    voicePitch: 0.92,
    voiceRate: 0.99,
    geminiVoice: 'Charon',
    preferredGender: 'male',
  },
  {
    id: '8',
    number: 8,
    name: 'CYRUS',
    role: 'Risk & Position Sizing Desk',
    specialty: 'Risk-to-Reward optimization, invalidation placement, Kelly fraction, drawdown defense',
    personality: 'Disciplined protector of capital; never approves a trade without strict stop-loss logic.',
    outfitStyle: 'armored',
    faceStyle: 'visor',
    primaryColor: '#064E3B',
    accentColor: '#10B981',
    emissiveColor: '#059669',
    voicePitch: 0.85,
    voiceRate: 0.97,
    geminiVoice: 'Fenrir',
    preferredGender: 'male',
  },
  {
    id: '9',
    number: 9,
    name: 'ZARA',
    role: 'Sentiment & Whale Flow Analyst',
    specialty: 'Volume delta spikes, retail crowding contrarian signals, catalyst/news sensitivity',
    personality: 'Fast, perceptive, detects abnormal volume surges and crowd euphoria/panic.',
    outfitStyle: 'minimal',
    faceStyle: 'prism_eye',
    primaryColor: '#312E81',
    accentColor: '#A78BFA',
    emissiveColor: '#8B5CF6',
    voicePitch: 1.16,
    voiceRate: 1.05,
    geminiVoice: 'Zephyr',
    preferredGender: 'female',
  },
  {
    id: 'master',
    number: 0,
    name: 'AURELIUS',
    role: 'Master AI — Sovereign Consensus',
    specialty: 'Synthesizing all 9 independent desks into final weighted BUY/SELL/WAIT execution verdicts',
    personality: 'Calm, supreme, decisive executive intelligence sitting at the center of the council.',
    outfitStyle: 'sovereign',
    faceStyle: 'sovereign_crown',
    primaryColor: '#CBD5E1',
    accentColor: '#F59E0B',
    emissiveColor: '#FBBF24',
    voicePitch: 0.82,
    voiceRate: 0.95,
    geminiVoice: 'Charon',
    preferredGender: 'male',
  },
];

export interface MarketInstrument {
  symbol: string;
  label: string;
  category: 'Crypto' | 'Forex' | 'Commodities' | 'Indices' | 'Equities';
  decimals: number;
}

export const GLOBAL_MARKETS: MarketInstrument[] = [
  { symbol: 'BTCUSDT', label: 'BTC / USDT', category: 'Crypto', decimals: 2 },
  { symbol: 'ETHUSDT', label: 'ETH / USDT', category: 'Crypto', decimals: 2 },
  { symbol: 'SOLUSDT', label: 'SOL / USDT', category: 'Crypto', decimals: 2 },
  { symbol: 'XAUUSD', label: 'Gold (XAU/USD)', category: 'Commodities', decimals: 2 },
  { symbol: 'USOIL', label: 'WTI Crude Oil', category: 'Commodities', decimals: 2 },
  { symbol: 'EURUSD', label: 'EUR / USD', category: 'Forex', decimals: 5 },
  { symbol: 'GBPUSD', label: 'GBP / USD', category: 'Forex', decimals: 5 },
  { symbol: 'USDJPY', label: 'USD / JPY', category: 'Forex', decimals: 3 },
  { symbol: 'SPX500', label: 'S&P 500 Index', category: 'Indices', decimals: 2 },
  { symbol: 'NAS100', label: 'NASDAQ 100', category: 'Indices', decimals: 2 },
  { symbol: 'NIFTY50', label: 'NIFTY 50 (NSE)', category: 'Indices', decimals: 2 },
  { symbol: 'NVDA', label: 'NVIDIA Corp', category: 'Equities', decimals: 2 },
  { symbol: 'RELIANCE.NS', label: 'Reliance Ind.', category: 'Equities', decimals: 2 },
];

export interface Candle {
  time: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SMCZone {
  id: string;
  type: 'BULL_OB' | 'BEAR_OB' | 'BULL_FVG' | 'BEAR_FVG' | 'BSL' | 'SSL';
  top: number;
  bottom: number;
  startTime: number;
  endTime: number;
  label: string;
}

export interface StructureEvent {
  time: number;
  price: number;
  type: 'BOS_UP' | 'BOS_DOWN' | 'CHOCH_UP' | 'CHOCH_DOWN';
}

export interface MarketSnapshot {
  symbol: string;
  timeframe: Timeframe;
  source: string;
  lastUpdated: string;
  price: number;
  changePct: number;
  high24: number;
  low24: number;
  rsi14: number;
  ema20: number;
  ema50: number;
  ema200: number;
  atr14: number;
  volatilityPct: number;
  trendBias: 'BULLISH' | 'BEARISH' | 'RANGING';
  liquiditySummary: string;
  candles: Candle[];
  smcZones: SMCZone[];
  structureEvents: StructureEvent[];
}

export interface AgentTradeAnalysis {
  agentId: AgentId;
  agentNumber: number;
  agentName: string;
  agentRole: string;
  signal: SignalAction;
  confidence: number;
  entry: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  riskReward: string;
  keyFinding: string;
  spokenScript: string;
  reasoning: string;
}

export interface MasterVerdict {
  signal: SignalAction;
  confidence: number;
  probabilityBull: number;
  probabilityBear: number;
  entry: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  riskReward: string;
  voteSplit: { buy: number; sell: number; wait: number };
  spokenScript: string;
  executiveSummary: string;
}

export interface ConferenceResult {
  id: string;
  symbol: string;
  timeframe: Timeframe;
  prompt: string;
  language: LanguageMode;
  createdAt: string;
  marketSnapshot: Omit<MarketSnapshot, 'candles'>;
  agentAnalyses: AgentTradeAnalysis[];
  masterVerdict: MasterVerdict;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  agentId: AgentId;
  content: string;
  timestamp: string;
  signal?: SignalAction;
  tradeSetup?: {
    entry: number;
    stopLoss: number;
    takeProfit1: number;
    takeProfit2: number;
    confidence: number;
    riskReward: string;
  };
}

export interface SavedReport {
  id: string;
  title: string;
  symbol: string;
  timeframe: Timeframe;
  createdAt: string;
  verdict: MasterVerdict;
  agentAnalyses: AgentTradeAnalysis[];
}

export interface SavedScreenshot {
  id: string;
  title: string;
  symbol: string;
  createdAt: string;
  dataUrl: string;
}

export interface SavedRecording {
  id: string;
  title: string;
  agentLabel: string;
  durationSec: number;
  createdAt: string;
  mimeType: string;
  dataUrl: string;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  targetPrice: number;
  condition: 'ABOVE' | 'BELOW';
  triggered: boolean;
  createdAt: string;
}
