import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AgentId,
  LanguageMode,
  PriceAlert,
  SavedRecording,
  SavedReport,
  SavedScreenshot,
  Timeframe,
} from './src/types/tradex.ts';
import { getMarketSnapshot } from './server/marketService.ts';
import {
  runAllNineConference,
  runSingleAgentChat,
  synthesizeAgentSpeech,
} from './server/agentService.ts';
import {
  addAlert,
  clearAgentMemory,
  deleteAlert,
  deleteRecording,
  deleteReport,
  deleteScreenshot,
  getAgentMemory,
  getAllVaultData,
  saveRecording,
  saveReport,
  saveScreenshot,
  updateAlertTriggered,
} from './server/memoryStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      timestamp: new Date().toISOString(),
    });
  });

  // Live Market OHLCV + SMC/ICT Snapshot
  app.get('/api/market/snapshot', async (req, res) => {
    try {
      const symbol = String(req.query.symbol || 'BTCUSDT').trim();
      const timeframe = String(req.query.timeframe || '15m') as Timeframe;
      const snapshot = await getMarketSnapshot(symbol, timeframe);
      res.json(snapshot);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load live market data.';
      res.status(502).json({ error: message });
    }
  });

  // Single Agent Private Chat
  app.post('/api/agents/chat', async (req, res) => {
    try {
      const { agentId, message, language, symbol, timeframe } = req.body as {
        agentId: AgentId;
        message: string;
        language?: LanguageMode;
        symbol?: string;
        timeframe?: Timeframe;
      };
      if (!agentId || !message?.trim()) {
        res.status(400).json({ error: 'agentId and message are required.' });
        return;
      }
      const snapshot = await getMarketSnapshot(symbol || 'BTCUSDT', timeframe || '15m');
      const result = await runSingleAgentChat({
        agentId,
        message: message.trim(),
        language: language || 'auto',
        marketSnapshot: snapshot,
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Agent chat failed.';
      res.status(500).json({ error: message });
    }
  });

  // All 9 Agents Simultaneous Analysis + Master AI Verdict
  app.post('/api/agents/conference', async (req, res) => {
    try {
      const { prompt, language, symbol, timeframe } = req.body as {
        prompt: string;
        language?: LanguageMode;
        symbol?: string;
        timeframe?: Timeframe;
      };
      if (!prompt?.trim()) {
        res.status(400).json({ error: 'Conference prompt is required.' });
        return;
      }
      const snapshot = await getMarketSnapshot(symbol || 'BTCUSDT', timeframe || '15m');
      const result = await runAllNineConference({
        prompt: prompt.trim(),
        language: language || 'auto',
        marketSnapshot: snapshot,
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'All-9 conference analysis failed.';
      res.status(500).json({ error: message });
    }
  });

  // High-fidelity Gemini Neural TTS
  app.post('/api/agents/tts', async (req, res) => {
    try {
      const { text, voiceName, style } = req.body as {
        text: string;
        voiceName?: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
        style?: string;
      };
      if (!text?.trim()) {
        res.status(400).json({ error: 'text is required.' });
        return;
      }
      const base64Audio = await synthesizeAgentSpeech({
        text: text.trim().slice(0, 800),
        voiceName: voiceName || 'Kore',
        style: style || 'Sharp, confident institutional financial analyst',
      });
      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TTS synthesis failed.';
      res.status(500).json({ error: message });
    }
  });

  // Permanent Agent Memory APIs
  app.get('/api/memory/:agentId', (req, res) => {
    const agentId = req.params.agentId as AgentId;
    res.json({ agentId, messages: getAgentMemory(agentId) });
  });

  app.delete('/api/memory/:agentId', (req, res) => {
    const agentId = req.params.agentId as AgentId;
    clearAgentMemory(agentId);
    res.json({ ok: true, agentId, messages: [] });
  });

  // Vault: Reports, Screenshots, Recordings, Alerts
  app.get('/api/vault', (_req, res) => {
    res.json(getAllVaultData());
  });

  app.post('/api/vault/reports', (req, res) => {
    const report = req.body as SavedReport;
    if (!report?.id || !report?.verdict) {
      res.status(400).json({ error: 'Invalid report payload.' });
      return;
    }
    res.json({ reports: saveReport(report) });
  });

  app.delete('/api/vault/reports/:id', (req, res) => {
    res.json({ reports: deleteReport(req.params.id) });
  });

  app.post('/api/vault/screenshots', (req, res) => {
    const shot = req.body as SavedScreenshot;
    if (!shot?.id || !shot?.dataUrl) {
      res.status(400).json({ error: 'Invalid screenshot payload.' });
      return;
    }
    res.json({ screenshots: saveScreenshot(shot) });
  });

  app.delete('/api/vault/screenshots/:id', (req, res) => {
    res.json({ screenshots: deleteScreenshot(req.params.id) });
  });

  app.post('/api/vault/recordings', (req, res) => {
    const rec = req.body as SavedRecording;
    if (!rec?.id || !rec?.dataUrl) {
      res.status(400).json({ error: 'Invalid recording payload.' });
      return;
    }
    res.json({ recordings: saveRecording(rec) });
  });

  app.delete('/api/vault/recordings/:id', (req, res) => {
    res.json({ recordings: deleteRecording(req.params.id) });
  });

  app.post('/api/alerts', (req, res) => {
    const alert = req.body as PriceAlert;
    if (!alert?.id || !alert?.symbol || !Number.isFinite(alert.targetPrice)) {
      res.status(400).json({ error: 'Invalid alert payload.' });
      return;
    }
    res.json({ alerts: addAlert(alert) });
  });

  app.patch('/api/alerts/:id', (req, res) => {
    const { triggered } = req.body as { triggered: boolean };
    res.json({ alerts: updateAlertTriggered(req.params.id, Boolean(triggered)) });
  });

  app.delete('/api/alerts/:id', (req, res) => {
    res.json({ alerts: deleteAlert(req.params.id) });
  });

  const httpServer = http.createServer(app);

  // Mount Vite in dev or serve dist/ in production
  if (!isProduction) {
    if (!process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    if (process.env.DISABLE_HMR === 'true') {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`TRADEX AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
