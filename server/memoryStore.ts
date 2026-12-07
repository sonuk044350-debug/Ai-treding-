import fs from 'fs';
import path from 'path';
import type {
  AgentId,
  ChatMessage,
  PriceAlert,
  SavedRecording,
  SavedReport,
  SavedScreenshot,
} from '../src/types/tradex.ts';

interface StoreSchema {
  memories: Record<AgentId, ChatMessage[]>;
  reports: SavedReport[];
  screenshots: SavedScreenshot[];
  recordings: SavedRecording[];
  alerts: PriceAlert[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'tradex_store.json');

function createEmptyStore(): StoreSchema {
  return {
    memories: {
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
    },
    reports: [],
    screenshots: [],
    recordings: [],
    alerts: [],
  };
}

let cachedStore: StoreSchema | null = null;

function ensureStore(): StoreSchema {
  if (cachedStore) return cachedStore;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreSchema>;
      const base = createEmptyStore();
      cachedStore = {
        memories: { ...base.memories, ...(parsed.memories ?? {}) },
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        screenshots: Array.isArray(parsed.screenshots) ? parsed.screenshots : [],
        recordings: Array.isArray(parsed.recordings) ? parsed.recordings : [],
        alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
      };
      return cachedStore;
    }
  } catch (err) {
    console.error('Failed to read memory store, initializing fresh:', err);
  }
  cachedStore = createEmptyStore();
  persistStore(cachedStore);
  return cachedStore;
}

function persistStore(store: StoreSchema): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

export function getAgentMemory(agentId: AgentId): ChatMessage[] {
  const store = ensureStore();
  return store.memories[agentId] ?? [];
}

export function appendAgentMessage(agentId: AgentId, msg: ChatMessage): ChatMessage[] {
  const store = ensureStore();
  const list = store.memories[agentId] ?? [];
  const next = [...list, msg].slice(-80); // Keep last 80 permanent turns per agent
  store.memories[agentId] = next;
  persistStore(store);
  return next;
}

export function clearAgentMemory(agentId: AgentId): void {
  const store = ensureStore();
  store.memories[agentId] = [];
  persistStore(store);
}

export function getAllVaultData() {
  const store = ensureStore();
  return {
    reports: store.reports,
    screenshots: store.screenshots,
    recordings: store.recordings,
    alerts: store.alerts,
  };
}

export function saveReport(report: SavedReport): SavedReport[] {
  const store = ensureStore();
  store.reports = [report, ...store.reports].slice(0, 40);
  persistStore(store);
  return store.reports;
}

export function deleteReport(id: string): SavedReport[] {
  const store = ensureStore();
  store.reports = store.reports.filter((r) => r.id !== id);
  persistStore(store);
  return store.reports;
}

export function saveScreenshot(shot: SavedScreenshot): SavedScreenshot[] {
  const store = ensureStore();
  store.screenshots = [shot, ...store.screenshots].slice(0, 24);
  persistStore(store);
  return store.screenshots;
}

export function deleteScreenshot(id: string): SavedScreenshot[] {
  const store = ensureStore();
  store.screenshots = store.screenshots.filter((s) => s.id !== id);
  persistStore(store);
  return store.screenshots;
}

export function saveRecording(rec: SavedRecording): SavedRecording[] {
  const store = ensureStore();
  store.recordings = [rec, ...store.recordings].slice(0, 20);
  persistStore(store);
  return store.recordings;
}

export function deleteRecording(id: string): SavedRecording[] {
  const store = ensureStore();
  store.recordings = store.recordings.filter((r) => r.id !== id);
  persistStore(store);
  return store.recordings;
}

export function addAlert(alert: PriceAlert): PriceAlert[] {
  const store = ensureStore();
  store.alerts = [alert, ...store.alerts].slice(0, 40);
  persistStore(store);
  return store.alerts;
}

export function updateAlertTriggered(id: string, triggered: boolean): PriceAlert[] {
  const store = ensureStore();
  store.alerts = store.alerts.map((a) => (a.id === id ? { ...a, triggered } : a));
  persistStore(store);
  return store.alerts;
}

export function deleteAlert(id: string): PriceAlert[] {
  const store = ensureStore();
  store.alerts = store.alerts.filter((a) => a.id !== id);
  persistStore(store);
  return store.alerts;
}
