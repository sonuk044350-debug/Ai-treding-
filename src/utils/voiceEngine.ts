import type { AgentId, AgentProfile, LanguageMode } from '../types/tradex.ts';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface ParsedVoiceCommand {
  agentSwitch?: AgentId;
  triggerAllNine?: boolean;
  interrupt?: boolean;
  cleanPrompt: string;
}

const HINDI_NUMBER_WORDS: Record<string, AgentId> = {
  एक: '1',
  दो: '2',
  तीन: '3',
  चार: '4',
  पांच: '5',
  पाँच: '5',
  छह: '6',
  सात: '7',
  आठ: '8',
  नौ: '9',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
};

export function parseVoiceCommand(transcript: string): ParsedVoiceCommand {
  const raw = transcript.trim();
  const lower = raw.toLowerCase();

  if (/\b(stop|cancel|quiet|chup|ruko|band karo|interrupt)\b/i.test(lower)) {
    return { interrupt: true, cleanPrompt: raw };
  }

  if (
    /\b(all\s*9|all\s*nine|sabhi\s*agent|all\s*agents|conference|meeting|group\s*analysis)\b/i.test(
      lower,
    )
  ) {
    return { triggerAllNine: true, cleanPrompt: raw };
  }

  if (/\b(master\s*ai|aurelius|master\s*agent)\b/i.test(lower)) {
    return { agentSwitch: 'master', cleanPrompt: raw };
  }

  // Number-based commands: "Agent 3", "Number 7", "एजेंट 2", "agent five"
  const digitMatch = lower.match(/(?:agent|एजेंट|number|no\.?)\s*#?\s*([1-9])\b/i);
  if (digitMatch) {
    return { agentSwitch: digitMatch[1] as AgentId, cleanPrompt: raw };
  }

  for (const [word, id] of Object.entries(HINDI_NUMBER_WORDS)) {
    const pattern = new RegExp(`(?:agent|एजेंट|number)\\s+${word}\\b`, 'i');
    if (pattern.test(raw)) {
      return { agentSwitch: id, cleanPrompt: raw };
    }
  }

  // Name-based switch
  const nameMap: Array<[RegExp, AgentId]> = [
    [/\bvexa\b/i, '1'],
    [/\bkronos\b/i, '2'],
    [/\blyra\b/i, '3'],
    [/\btitan\b/i, '4'],
    [/\borion\b/i, '5'],
    [/\bnova\b/i, '6'],
    [/\baxiom\b/i, '7'],
    [/\bcyrus\b/i, '8'],
    [/\bzara\b/i, '9'],
  ];
  for (const [re, id] of nameMap) {
    if (re.test(lower)) {
      return { agentSwitch: id, cleanPrompt: raw };
    }
  }

  return { cleanPrompt: raw };
}

export class VoiceController {
  private activeAudio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private ampRaf = 0;
  private cancelled = false;
  private recognition: SpeechRecognitionInstance | null = null;

  public stopSpeaking(): void {
    this.cancelled = true;
    cancelAnimationFrame(this.ampRaf);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio.src = '';
      this.activeAudio = null;
    }
  }

  public isSpeechRecognitionSupported(): boolean {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as Record<string, unknown>;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }

  public startListening(params: {
    language: LanguageMode;
    onTranscript: (text: string, isFinal: boolean) => void;
    onEnd: () => void;
    onError: (msg: string) => void;
  }): void {
    this.stopListening();
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      params.onError('Speech recognition is not supported on this browser.');
      return;
    }

    const rec = new Rec();
    rec.lang = params.language === 'hi' ? 'hi-IN' : 'en-US';
    rec.interimResults = true;
    rec.continuous = false;

    rec.onresult = (event) => {
      let full = '';
      let finalFlag = false;
      for (let i = 0; i < event.results.length; i++) {
        full += event.results[i][0].transcript;
        if (event.results[i].isFinal) finalFlag = true;
      }
      params.onTranscript(full.trim(), finalFlag);
    };

    rec.onerror = (e) => {
      params.onError(e.error || 'Voice capture error');
    };

    rec.onend = () => {
      params.onEnd();
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      params.onError('Microphone busy or permission denied.');
    }
  }

  public stopListening(): void {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
  }

  public async speakAgent(params: {
    agent: AgentProfile;
    text: string;
    language: LanguageMode;
    useNeuralTts: boolean;
    onAmplitude: (amp: number) => void;
  }): Promise<void> {
    this.stopSpeaking();
    this.cancelled = false;
    const { agent, text, language, useNeuralTts, onAmplitude } = params;
    if (!text.trim()) return;

    if (useNeuralTts) {
      try {
        const res = await fetch('/api/agents/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voiceName: agent.geminiVoice,
            style: `${agent.role}: ${agent.personality}`,
          }),
        });
        if (res.ok && !this.cancelled) {
          const data = (await res.json()) as { audioBase64?: string };
          if (data.audioBase64) {
            await this.playBase64AudioWithLipSync(data.audioBase64, onAmplitude);
            return;
          }
        }
      } catch {
        // Fallback to instant Web Speech API if neural TTS fails or offline
      }
    }

    if (this.cancelled) return;
    await this.speakBrowserSynthesis(agent, text, language, onAmplitude);
  }

  private async playBase64AudioWithLipSync(
    base64Wav: string,
    onAmplitude: (amp: number) => void,
  ): Promise<void> {
    return new Promise((resolve) => {
      const audio = new Audio(`data:audio/wav;base64,${base64Wav}`);
      this.activeAudio = audio;

      try {
        if (!this.audioCtx) {
          this.audioCtx = new AudioContext();
        }
        if (this.audioCtx.state === 'suspended') {
          void this.audioCtx.resume();
        }
        const source = this.audioCtx.createMediaElementSource(audio);
        const analyser = this.audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyser.connect(this.audioCtx.destination);
        this.analyser = analyser;

        const bins = new Uint8Array(analyser.frequencyBinCount);
        const pump = () => {
          if (this.cancelled || audio.paused || audio.ended) {
            onAmplitude(0);
            return;
          }
          analyser.getByteFrequencyData(bins);
          let sum = 0;
          for (let i = 0; i < bins.length; i++) sum += bins[i];
          const avg = sum / bins.length / 180;
          onAmplitude(Math.min(1, avg));
          this.ampRaf = requestAnimationFrame(pump);
        };
        audio.onplay = () => pump();
      } catch {
        // Fallback synthetic lip-sync if AudioContext blocked
        const start = performance.now();
        const pump = () => {
          if (this.cancelled || audio.paused || audio.ended) {
            onAmplitude(0);
            return;
          }
          const t = (performance.now() - start) * 0.015;
          onAmplitude(0.45 + 0.4 * Math.abs(Math.sin(t)));
          this.ampRaf = requestAnimationFrame(pump);
        };
        audio.onplay = () => pump();
      }

      audio.onended = () => {
        cancelAnimationFrame(this.ampRaf);
        onAmplitude(0);
        resolve();
      };
      audio.onerror = () => {
        cancelAnimationFrame(this.ampRaf);
        onAmplitude(0);
        resolve();
      };

      void audio.play().catch(() => {
        onAmplitude(0);
        resolve();
      });
    });
  }

  private speakBrowserSynthesis(
    agent: AgentProfile,
    text: string,
    language: LanguageMode,
    onAmplitude: (amp: number) => void,
  ): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }

      const utter = new SpeechSynthesisUtterance(text);
      const isDevanagari = /[\u0900-\u097F]/.test(text);
      const langCode = language === 'hi' || isDevanagari ? 'hi-IN' : 'en-US';
      utter.lang = langCode;
      utter.pitch = agent.voicePitch;
      utter.rate = agent.voiceRate;

      const voices = window.speechSynthesis.getVoices();
      const matchingVoices = voices.filter((v) =>
        v.lang.toLowerCase().startsWith(langCode.slice(0, 2)),
      );
      if (matchingVoices.length > 0) {
        utter.voice = matchingVoices[agent.number % matchingVoices.length];
      }

      let speaking = true;
      const startTime = performance.now();
      const animateMouth = () => {
        if (!speaking || this.cancelled) {
          onAmplitude(0);
          return;
        }
        const t = (performance.now() - startTime) * 0.018;
        const amp = 0.35 + 0.45 * Math.abs(Math.sin(t) * Math.cos(t * 0.47));
        onAmplitude(amp);
        this.ampRaf = requestAnimationFrame(animateMouth);
      };

      utter.onstart = () => {
        animateMouth();
      };
      utter.onend = () => {
        speaking = false;
        cancelAnimationFrame(this.ampRaf);
        onAmplitude(0);
        resolve();
      };
      utter.onerror = () => {
        speaking = false;
        cancelAnimationFrame(this.ampRaf);
        onAmplitude(0);
        resolve();
      };

      window.speechSynthesis.speak(utter);
    });
  }
}

export class AuthorizedRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startTs = 0;
  private stream: MediaStream | null = null;

  public async start(): Promise<void> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.stream = stream;
    this.chunks = [];
    this.startTs = Date.now();
    const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
    const rec = new MediaRecorder(stream, { mimeType });
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    rec.start();
    this.recorder = rec;
  }

  public stop(): Promise<{ dataUrl: string; mimeType: string; durationSec: number }> {
    return new Promise((resolve, reject) => {
      const rec = this.recorder;
      if (!rec) {
        reject(new Error('No active recording.'));
        return;
      }
      rec.onstop = () => {
        const durationSec = Math.max(1, Math.round((Date.now() - this.startTs) / 1000));
        const blob = new Blob(this.chunks, { type: rec.mimeType });
        const reader = new FileReader();
        reader.onloadend = () => {
          this.stream?.getTracks().forEach((t) => t.stop());
          this.stream = null;
          this.recorder = null;
          resolve({
            dataUrl: String(reader.result || ''),
            mimeType: rec.mimeType,
            durationSec,
          });
        };
        reader.readAsDataURL(blob);
      };
      rec.stop();
    });
  }
}
