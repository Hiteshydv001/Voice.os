import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mic, MicOff, PhoneOff, Send, X, Sparkles, KeyRound, Loader2 } from 'lucide-react';
import { Agent, ChatMessage } from '../types';
import { chatWithAgent } from '../services/geminiService';
import { APIKeyService } from '../services/apiKeyService';
import { GeminiLiveSession, LiveStatus, buildAgentInstruction } from '../services/geminiLiveService';

interface CallSimulatorProps {
  agent: Agent;
  onClose: () => void;
}

type Line = ChatMessage & { final: boolean };

const STATUS_LABEL: Record<LiveStatus, string> = {
  idle: 'Ready',
  connecting: 'Connecting…',
  listening: 'Listening',
  speaking: 'Speaking',
  ended: 'Call ended',
  error: 'Error',
};

function openingFor(agent: Agent) {
  return agent.script.opening.replace(
    /(?:Hello|Hi|Hey),?\s+(?:this\s+is|I'm|I am)\s+[A-Za-z0-9_]+/i,
    (m) => `${m.split(/\s+(?:this\s+is|I'm|I am)\s+/i)[0]} this is ${agent.name}`
  );
}

const CallSimulator: React.FC<CallSimulatorProps> = ({ agent, onClose }) => {
  const settings = useRef(APIKeyService.getVoiceSettings()).current;
  const isLive = settings.engine === 'gemini-live';

  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState<LiveStatus>('idle');
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);
  const [input, setInput] = useState('');
  const [micLevel, setMicLevel] = useState(0);

  const liveRef = useRef<GeminiLiveSession | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<Line[]>([]);
  linesRef.current = lines;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [lines]);

  // Merge a streaming transcript chunk into the last line of the same speaker.
  const upsert = useCallback((role: 'user' | 'agent', text: string, final: boolean) => {
    setLines((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && !last.final) {
        const next = prev.slice(0, -1);
        next.push({ ...last, text, final });
        return next;
      }
      return [...prev, { role, text, final, timestamp: Date.now() }];
    });
  }, []);

  // ---------------------------------------------------------------- Gemini Live
  const startLive = useCallback(async () => {
    setError('');
    setLines([]);
    const session = new GeminiLiveSession(
      {
        apiKey: settings.geminiKey,
        model: settings.model,
        voice: settings.voice,
        systemInstruction: buildAgentInstruction(agent),
        openingLine: openingFor(agent),
      },
      {
        onStatus: setStatus,
        onTranscript: upsert,
        onError: setError,
        onMicLevel: setMicLevel,
      }
    );
    liveRef.current = session;
    await session.start();
  }, [agent, settings, upsert]);

  // ------------------------------------------------------ Browser fallback (STT/TTS)
  const recognitionRef = useRef<any>(null);
  const speakingRef = useRef(false);
  const activeRef = useRef(false);
  const busyRef = useRef(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;

  const listen = useCallback(() => {
    if (!activeRef.current || speakingRef.current || mutedRef.current) return;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    try {
      recognitionRef.current?.abort();
    } catch {
      /* noop */
    }
    const rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e: any) => {
      let text = '';
      let isFinal = false;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
        if (e.results[i].isFinal) isFinal = true;
      }
      upsert('user', text.trim(), isFinal);
      if (isFinal && text.trim()) respond(text.trim());
    };
    rec.onend = () => {
      // Keep the line open: restart unless we're answering or the agent is talking.
      if (activeRef.current && !speakingRef.current && !busyRef.current) setTimeout(listen, 150);
    };
    rec.onerror = (e: any) => {
      if (e.error === 'not-allowed') {
        setError('Microphone access was blocked. Allow the mic and try again, or type below.');
        activeRef.current = false;
      }
    };
    recognitionRef.current = rec;
    try {
      rec.start();
      setStatus('listening');
    } catch {
      /* already started */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upsert]);

  const speak = useCallback(
    (text: string) =>
      new Promise<void>((resolve) => {
        const synth = window.speechSynthesis;
        if (!synth) return resolve();
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        const voices = synth.getVoices();
        u.voice =
          voices.find((v) => /Google US English|Samantha|Aria|Jenny/i.test(v.name)) ||
          voices.find((v) => v.lang?.startsWith('en')) ||
          null;
        u.onstart = () => {
          speakingRef.current = true;
          setStatus('speaking');
        };
        const done = () => {
          speakingRef.current = false;
          resolve();
        };
        u.onend = done;
        u.onerror = done;
        try {
          recognitionRef.current?.abort();
        } catch {
          /* noop */
        }
        synth.speak(u);
      }),
    []
  );

  const respond = useCallback(
    async (userText: string) => {
      busyRef.current = true;
      setStatus('connecting');
      const history: ChatMessage[] = linesRef.current.filter((l) => l.final).map(({ role, text, timestamp }) => ({ role, text, timestamp }));
      const reply = await chatWithAgent(agent, history, userText);
      upsert('agent', reply, true);
      busyRef.current = false;
      await speak(reply);
      if (activeRef.current) listen();
    },
    [agent, listen, speak, upsert]
  );

  const startBrowser = useCallback(async () => {
    setError('');
    setLines([]);
    activeRef.current = true;
    const opening = openingFor(agent);
    upsert('agent', opening, true);
    await speak(opening);
    listen();
  }, [agent, listen, speak, upsert]);

  // ------------------------------------------------------------------ lifecycle
  const start = isLive ? startLive : startBrowser;

  useEffect(() => {
    start();
    return () => {
      liveRef.current?.stop();
      activeRef.current = false;
      try {
        recognitionRef.current?.abort();
      } catch {
        /* noop */
      }
      window.speechSynthesis?.cancel();
    };
    // Run once per opened modal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hangUp = () => {
    liveRef.current?.stop();
    activeRef.current = false;
    try {
      recognitionRef.current?.abort();
    } catch {
      /* noop */
    }
    window.speechSynthesis?.cancel();
    setStatus('ended');
  };

  const toggleMute = () => {
    const next = !muted;
    mutedRef.current = next;
    setMuted(next);
    if (isLive) liveRef.current?.setMuted(next);
    else if (next) {
      try {
        recognitionRef.current?.abort();
      } catch {
        /* noop */
      }
    } else setTimeout(listen, 0);
  };

  const sendTyped = () => {
    const text = input.trim();
    if (!text) return;
    setInput('');
    if (isLive) liveRef.current?.sendText(text);
    else {
      upsert('user', text, true);
      window.speechSynthesis?.cancel();
      respond(text);
    }
  };

  const inCall = status !== 'ended' && status !== 'error';
  const orbScale = status === 'speaking' ? 1.08 : 1 + micLevel * 0.25;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="vo-card w-full max-w-lg flex flex-col max-h-[85vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--vo-line)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-full bg-neutral-900 text-white flex items-center justify-center text-sm font-medium shrink-0">
              {agent.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="font-medium text-[15px] truncate">{agent.name}</p>
              <p className="text-xs text-[var(--vo-muted)] flex items-center gap-1.5">
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    status === 'speaking' ? 'bg-[var(--vo-accent)] animate-pulse' : status === 'listening' ? 'bg-emerald-500' : status === 'error' ? 'bg-red-500' : 'bg-neutral-300'
                  }`}
                />
                {STATUS_LABEL[status]}
                <span className="text-neutral-300">·</span>
                {isLive ? `Gemini Live · ${settings.voice}` : 'Browser voice'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="vo-icon-btn" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Orb */}
        <div className="flex flex-col items-center justify-center pt-6 pb-4">
          <div className="relative h-24 w-24 flex items-center justify-center">
            <div
              className="absolute inset-0 rounded-full bg-gradient-to-b from-[#5b93ff] to-[#3a71f2] opacity-15 transition-transform duration-150"
              style={{ transform: `scale(${orbScale * 1.25})` }}
            />
            <div
              className="h-16 w-16 rounded-full bg-gradient-to-b from-[#5b93ff] to-[#3a71f2] shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_8px_24px_-8px_rgba(58,113,242,.6)] transition-transform duration-150 flex items-center justify-center"
              style={{ transform: `scale(${orbScale})` }}
            >
              {status === 'connecting' ? <Loader2 className="h-5 w-5 text-white animate-spin" /> : <Mic className="h-5 w-5 text-white" />}
            </div>
          </div>
          {!isLive && (
            <Link to="/app/settings" onClick={onClose} className="mt-4 inline-flex items-center gap-1.5 text-xs text-[var(--vo-muted)] hover:text-neutral-900">
              <Sparkles className="h-3.5 w-3.5 text-[var(--vo-orange)]" />
              Add a Gemini key for realtime, natural voice
            </Link>
          )}
        </div>

        {/* Transcript */}
        <div className="flex-1 overflow-y-auto px-5 pb-4 space-y-3 min-h-[160px]">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 flex items-start gap-2">
              <KeyRound className="h-4 w-4 mt-0.5 shrink-0" />
              <div>
                {error}{' '}
                <Link to="/app/settings" onClick={onClose} className="underline underline-offset-2">
                  Open settings
                </Link>
              </div>
            </div>
          )}
          {lines.map((l, i) => (
            <div key={i} className={`flex ${l.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[14px] leading-relaxed ${
                  l.role === 'user'
                    ? 'bg-neutral-900 text-white rounded-br-md'
                    : 'bg-[var(--vo-surface-2)] text-neutral-900 rounded-bl-md'
                } ${l.final ? '' : 'opacity-70'}`}
              >
                {l.text}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        {/* Controls */}
        <div className="border-t border-[var(--vo-line)] p-3 flex items-center gap-2">
          {inCall ? (
            <>
              <button onClick={toggleMute} className={`vo-icon-btn h-10 w-10 ${muted ? 'bg-red-50 text-red-600 border-red-200' : ''}`} aria-label={muted ? 'Unmute' : 'Mute'}>
                {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <div className="flex-1 relative">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendTyped()}
                  placeholder="Talk, or type a message…"
                  className="vo-input pr-10"
                />
                <button onClick={sendTyped} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-neutral-400 hover:text-neutral-900" aria-label="Send">
                  <Send className="h-4 w-4" />
                </button>
              </div>
              <button onClick={hangUp} className="h-10 px-4 rounded-[10px] bg-red-500 hover:bg-red-600 text-white text-sm font-medium inline-flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,.25)]">
                <PhoneOff className="h-4 w-4" /> End
              </button>
            </>
          ) : (
            <>
              <button onClick={onClose} className="vo-btn-secondary flex-1">Close</button>
              <button onClick={() => start()} className="vo-btn-primary flex-1">Call again</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default CallSimulator;
