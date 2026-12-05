// Gemini Live (realtime, speech-to-speech) client that runs fully in the browser.
//
// Mic audio is captured with an AudioWorklet, resampled to 16 kHz PCM16 and streamed
// over the Live API WebSocket. Model audio (PCM16, usually 24 kHz) is scheduled
// gap-free on an AudioContext. When the server reports `interrupted` (the user
// barged in), queued playback is dropped immediately so the agent stops talking.

const LIVE_WS_URL =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

const INPUT_RATE = 16000;
const DEFAULT_OUTPUT_RATE = 24000;

export type LiveStatus = 'idle' | 'connecting' | 'listening' | 'speaking' | 'ended' | 'error';

export interface LiveCallbacks {
  onStatus?: (status: LiveStatus) => void;
  /** Streaming transcript. `final` is true when that turn is finished. */
  onTranscript?: (role: 'user' | 'agent', text: string, final: boolean) => void;
  onError?: (message: string) => void;
  /** 0..1 microphone level, for a meter. */
  onMicLevel?: (level: number) => void;
}

export interface LiveOptions {
  apiKey: string;
  model: string;
  voice: string;
  systemInstruction: string;
  /** If set, the agent says this first, as soon as the call connects. */
  openingLine?: string;
}

const WORKLET_SOURCE = `
class MicCapture extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(2048); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice(0)); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('mic-capture', MicCapture);
`;

function downsample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLength = Math.floor(input.length / ratio);
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    // Average the source samples that fall into this output slot (cheap low-pass).
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = end > start ? sum / (end - start) : input[start] || 0;
  }
  return out;
}

function floatToPcm16Base64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk) as unknown as number[]);
  }
  return btoa(binary);
}

function base64Pcm16ToFloat(b64: string): Float32Array {
  const binary = atob(b64);
  const len = binary.length >> 1;
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    let v = binary.charCodeAt(i * 2) | (binary.charCodeAt(i * 2 + 1) << 8);
    if (v >= 0x8000) v -= 0x10000;
    out[i] = v / 0x8000;
  }
  return out;
}

export class GeminiLiveSession {
  private ws?: WebSocket;
  private micStream?: MediaStream;
  private inCtx?: AudioContext;
  private outCtx?: AudioContext;
  private worklet?: AudioWorkletNode;
  private playing = new Set<AudioBufferSourceNode>();
  private nextPlayTime = 0;
  private status: LiveStatus = 'idle';
  private ready = false;
  private muted = false;
  private closedByUser = false;
  private userText = '';
  private agentText = '';

  constructor(private opts: LiveOptions, private cb: LiveCallbacks = {}) {}

  get currentStatus() {
    return this.status;
  }

  async start(): Promise<void> {
    this.closedByUser = false;
    this.setStatus('connecting');

    if (!this.opts.apiKey) {
      this.fail('Add your Gemini API key in Settings → API keys to use realtime voice.');
      return;
    }

    try {
      // Ask for the mic first so the permission prompt shows before we open the socket.
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch {
      this.fail('Microphone access was blocked. Allow the mic for this site and try again.');
      return;
    }

    // Created inside the click handler's async chain, so autoplay policies allow them.
    this.outCtx = new AudioContext({ sampleRate: DEFAULT_OUTPUT_RATE });
    this.inCtx = new AudioContext();
    await Promise.all([this.outCtx.resume(), this.inCtx.resume()]);

    const url = `${LIVE_WS_URL}?key=${encodeURIComponent(this.opts.apiKey)}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => this.sendSetup();
    ws.onmessage = (evt) => this.handleMessage(evt.data);
    ws.onerror = () => {
      /* onclose carries the reason */
    };
    ws.onclose = (evt) => {
      if (this.closedByUser) return;
      const reason = evt.reason ? `: ${evt.reason}` : '';
      if (evt.code === 1000 && !reason) {
        this.cleanup();
        this.setStatus('ended');
      } else {
        this.fail(`Voice connection closed (${evt.code})${reason}`);
      }
    };
  }

  /** Send a typed message mid-call. The agent answers out loud. */
  sendText(text: string) {
    if (!this.ready || !text.trim()) return;
    this.stopPlayback();
    this.finishUserTurn();
    this.cb.onTranscript?.('user', text.trim(), true);
    this.send({
      clientContent: { turns: [{ role: 'user', parts: [{ text: text.trim() }] }], turnComplete: true },
    });
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted && this.ready) this.send({ realtimeInput: { audioStreamEnd: true } });
  }

  stop() {
    this.closedByUser = true;
    this.cleanup();
    this.setStatus('ended');
  }

  // ---------------------------------------------------------------------------

  private sendSetup() {
    this.send({
      setup: {
        model: this.opts.model.startsWith('models/') ? this.opts.model : `models/${this.opts.model}`,
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: this.opts.voice } } },
        },
        systemInstruction: { parts: [{ text: this.opts.systemInstruction }] },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      },
    });
  }

  private async handleMessage(data: unknown) {
    let text: string;
    if (typeof data === 'string') text = data;
    else if (data instanceof Blob) text = await data.text();
    else if (data instanceof ArrayBuffer) text = new TextDecoder().decode(data);
    else return;

    let msg: any;
    try {
      msg = JSON.parse(text);
    } catch {
      return;
    }

    if (msg.setupComplete) {
      this.ready = true;
      await this.startMic();
      if (this.opts.openingLine) {
        this.send({
          clientContent: {
            turns: [
              {
                role: 'user',
                parts: [
                  {
                    text: `(The call just connected. Greet the customer now by saying this, naturally: "${this.opts.openingLine}")`,
                  },
                ],
              },
            ],
            turnComplete: true,
          },
        });
      } else {
        this.setStatus('listening');
      }
      return;
    }

    if (msg.error) {
      this.fail(msg.error.message || 'Gemini Live returned an error.');
      return;
    }

    if (msg.goAway) {
      // Server will close soon (session length limit). Nothing to recover mid-test-call.
      console.warn('Gemini Live goAway', msg.goAway);
    }

    const sc = msg.serverContent;
    if (!sc) return;

    if (sc.interrupted) {
      // User started talking over the agent: cut audio right away.
      this.stopPlayback();
      this.finishAgentTurn();
      this.setStatus('listening');
    }

    if (sc.inputTranscription?.text) {
      this.userText += sc.inputTranscription.text;
      this.cb.onTranscript?.('user', this.userText.trim(), false);
    }

    if (sc.outputTranscription?.text) {
      this.finishUserTurn();
      this.agentText += sc.outputTranscription.text;
      this.cb.onTranscript?.('agent', this.agentText.trim(), false);
    }

    const parts = sc.modelTurn?.parts || [];
    for (const part of parts) {
      const inline = part.inlineData;
      if (inline?.data && (inline.mimeType || '').startsWith('audio/')) {
        this.finishUserTurn();
        const rateMatch = /rate=(\d+)/.exec(inline.mimeType || '');
        this.playChunk(inline.data, rateMatch ? parseInt(rateMatch[1], 10) : DEFAULT_OUTPUT_RATE);
      }
    }

    if (sc.turnComplete) {
      this.finishAgentTurn();
      if (this.playing.size === 0) this.setStatus('listening');
    }
  }

  private async startMic() {
    if (!this.inCtx || !this.micStream) return;
    const blobUrl = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'application/javascript' }));
    try {
      await this.inCtx.audioWorklet.addModule(blobUrl);
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
    const source = this.inCtx.createMediaStreamSource(this.micStream);
    this.worklet = new AudioWorkletNode(this.inCtx, 'mic-capture');
    const fromRate = this.inCtx.sampleRate;
    this.worklet.port.onmessage = (e: MessageEvent<Float32Array>) => {
      const frame = e.data;
      if (this.cb.onMicLevel) {
        let peak = 0;
        for (let i = 0; i < frame.length; i++) peak = Math.max(peak, Math.abs(frame[i]));
        this.cb.onMicLevel(this.muted ? 0 : Math.min(1, peak * 1.6));
      }
      if (!this.ready || this.muted) return;
      const pcm = downsample(frame, fromRate, INPUT_RATE);
      this.send({ realtimeInput: { audio: { data: floatToPcm16Base64(pcm), mimeType: `audio/pcm;rate=${INPUT_RATE}` } } });
    };
    source.connect(this.worklet);
    // Keep the graph pulling without sending mic audio to the speakers.
    const sink = this.inCtx.createGain();
    sink.gain.value = 0;
    this.worklet.connect(sink).connect(this.inCtx.destination);
  }

  private playChunk(b64: string, rate: number) {
    const ctx = this.outCtx;
    if (!ctx) return;
    const samples = base64Pcm16ToFloat(b64);
    if (samples.length === 0) return;
    const buffer = ctx.createBuffer(1, samples.length, rate);
    buffer.getChannelData(0).set(samples);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    // Small lead-in on the first chunk absorbs network jitter; later chunks butt up exactly.
    const now = ctx.currentTime;
    if (this.nextPlayTime < now) this.nextPlayTime = now + 0.05;
    src.start(this.nextPlayTime);
    this.nextPlayTime += buffer.duration;

    this.playing.add(src);
    this.setStatus('speaking');
    src.onended = () => {
      this.playing.delete(src);
      if (this.playing.size === 0 && this.status === 'speaking') this.setStatus('listening');
    };
  }

  private stopPlayback() {
    for (const src of this.playing) {
      try {
        src.stop();
      } catch {
        /* already stopped */
      }
    }
    this.playing.clear();
    this.nextPlayTime = 0;
  }

  private finishUserTurn() {
    if (this.userText.trim()) this.cb.onTranscript?.('user', this.userText.trim(), true);
    this.userText = '';
  }

  private finishAgentTurn() {
    if (this.agentText.trim()) this.cb.onTranscript?.('agent', this.agentText.trim(), true);
    this.agentText = '';
  }

  private send(obj: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
  }

  private setStatus(s: LiveStatus) {
    if (this.status === s) return;
    this.status = s;
    this.cb.onStatus?.(s);
  }

  private fail(message: string) {
    this.cleanup();
    this.setStatus('error');
    this.cb.onError?.(message);
  }

  private cleanup() {
    this.ready = false;
    this.stopPlayback();
    try {
      this.worklet?.disconnect();
    } catch {
      /* noop */
    }
    this.worklet = undefined;
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = undefined;
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) {
      this.ws.onclose = null;
      this.ws.close(1000);
    }
    this.ws = undefined;
    this.inCtx?.close().catch(() => {});
    this.outCtx?.close().catch(() => {});
    this.inCtx = undefined;
    this.outCtx = undefined;
  }
}

/** System prompt for a sales voice agent, shared by Gemini Live and the text fallback. */
export function buildAgentInstruction(agent: {
  name: string;
  tone: string;
  productDescription: string;
  goal: string;
  script: { opening: string; objectionHandling: string; closing: string };
}): string {
  return `You are ${agent.name}, a voice agent on a live phone call. Always introduce yourself as ${agent.name}.
Tone: ${agent.tone}.
What you're calling about: ${agent.productDescription}
Your goal: ${agent.goal}

Script guidance:
- Opening (say once, at the start): "${agent.script.opening}"
- Handling objections: "${agent.script.objectionHandling}"
- Closing, once they agree: "${agent.script.closing}"

How to talk:
- This is spoken audio. Keep each reply to one or two short sentences, then let the customer talk.
- Sound like a person: natural, warm, no lists, no markdown, no emojis.
- If you get interrupted, stop and respond to what they said.
- Only ever speak as ${agent.name}. Never speak for the customer.`;
}
