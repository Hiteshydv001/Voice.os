import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Check, Loader2, AudioLines, ShieldCheck, ExternalLink, Trash2 } from 'lucide-react';
import {
  APIKeyService,
  APIKeys,
  GEMINI_LIVE_MODELS,
  GEMINI_VOICES,
  DEFAULT_LIVE_MODEL,
  DEFAULT_VOICE,
  VoiceEngine,
} from '../services/apiKeyService';

type TestState = { state: 'idle' | 'testing' | 'ok' | 'fail'; message?: string };

const KeyField: React.FC<{
  label: string;
  hint: React.ReactNode;
  value: string;
  placeholder: string;
  onChange: (v: string) => void;
}> = ({ label, hint, value, placeholder, onChange }) => {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="block text-sm font-medium mb-1.5">{label}</label>
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          className="vo-input pr-10 font-[var(--vo-mono)]"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-neutral-400 hover:text-neutral-900"
          aria-label={show ? 'Hide key' : 'Show key'}
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      <p className="text-xs text-[var(--vo-muted)] mt-1.5">{hint}</p>
    </div>
  );
};

const Settings: React.FC = () => {
  const initial = APIKeyService.loadAPIKeys();
  const [keys, setKeys] = useState<APIKeys>({
    ...initial,
    voiceEngine: initial.voiceEngine || 'gemini-live',
    geminiLiveModel: initial.geminiLiveModel || DEFAULT_LIVE_MODEL,
    geminiVoice: initial.geminiVoice || DEFAULT_VOICE,
  });
  const [saved, setSaved] = useState(false);
  const [test, setTest] = useState<TestState>({ state: 'idle' });
  const platform = APIKeyService.hasPlatformKeys();

  const update = (patch: Partial<APIKeys>) => {
    setKeys((k) => ({ ...k, ...patch }));
    setSaved(false);
  };

  const save = () => {
    APIKeyService.saveAPIKeys({
      ...keys,
      useOwnGemini: !!keys.geminiApiKey,
      useOwnGroq: !!keys.groqApiKey,
      useOwnDeepgram: !!keys.deepgramApiKey,
      useOwnMinimax: !!keys.minimaxApiKey,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const testGemini = async () => {
    const key = keys.geminiApiKey || '';
    if (!key) {
      setTest({ state: 'fail', message: 'Paste a key first.' });
      return;
    }
    setTest({ state: 'testing' });
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
        headers: { 'x-goog-api-key': key },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const ids: string[] = (data.models || []).map((m: any) => String(m.name).replace('models/', ''));
      const liveOk = ids.includes(keys.geminiLiveModel || DEFAULT_LIVE_MODEL);
      setTest({
        state: 'ok',
        message: liveOk
          ? `Key works. ${keys.geminiLiveModel} is available.`
          : `Key works. ${keys.geminiLiveModel} wasn't in this key's model list. If calls fail, pick another Live model.`,
      });
    } catch (e: any) {
      setTest({ state: 'fail', message: e.message || 'Could not reach Gemini.' });
    }
  };

  const clearAll = () => {
    APIKeyService.clearUserKeys();
    setKeys({
      useOwnGemini: false,
      useOwnGroq: false,
      useOwnDeepgram: false,
      useOwnMinimax: false,
      voiceEngine: 'gemini-live',
      geminiLiveModel: DEFAULT_LIVE_MODEL,
      geminiVoice: DEFAULT_VOICE,
    });
    setTest({ state: 'idle' });
  };

  const engine = keys.voiceEngine as VoiceEngine;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="vo-h1">Settings</h1>
        <p className="vo-sub">Bring your own API keys and pick how your agents sound.</p>
      </div>

      {/* Voice */}
      <section className="vo-card p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="vo-icon-tile"><AudioLines className="h-4 w-4" /></div>
          <div>
            <h2 className="font-medium">Voice engine</h2>
            <p className="text-sm text-[var(--vo-muted)]">Used for test calls in the browser.</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {([
            { id: 'gemini-live', title: 'Gemini Live', desc: 'Realtime speech-to-speech. Natural voice, you can interrupt it. Needs a Gemini key.' },
            { id: 'browser', title: 'Browser voice', desc: 'Built-in speech recognition and text-to-speech. Free, more robotic, Chrome works best.' },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => update({ voiceEngine: opt.id })}
              className={`text-left rounded-xl border p-4 transition-all ${
                engine === opt.id
                  ? 'border-[var(--vo-accent)] ring-4 ring-[var(--vo-accent)]/10 bg-white'
                  : 'border-[var(--vo-line)] bg-[var(--vo-surface)] hover:border-neutral-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-medium text-sm">{opt.title}</span>
                {engine === opt.id && <Check className="h-4 w-4 text-[var(--vo-accent)]" />}
              </div>
              <p className="text-xs text-[var(--vo-muted)] mt-1 leading-relaxed">{opt.desc}</p>
            </button>
          ))}
        </div>

        {engine === 'gemini-live' && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Live model</label>
              <select className="vo-input" value={keys.geminiLiveModel} onChange={(e) => update({ geminiLiveModel: e.target.value })}>
                {GEMINI_LIVE_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Voice</label>
              <select className="vo-input" value={keys.geminiVoice} onChange={(e) => update({ geminiVoice: e.target.value })}>
                {GEMINI_VOICES.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>
          </div>
        )}
      </section>

      {/* Keys */}
      <section className="vo-card p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="vo-icon-tile"><KeyRound className="h-4 w-4" /></div>
          <div>
            <h2 className="font-medium">API keys</h2>
            <p className="text-sm text-[var(--vo-muted)]">Leave a field empty to use the platform key{platform.gemini ? ' (one is configured)' : ''}.</p>
          </div>
        </div>

        <div className="space-y-2">
          <KeyField
            label="Gemini API key"
            placeholder="AIza…"
            value={keys.geminiApiKey || ''}
            onChange={(v) => {
              update({ geminiApiKey: v });
              setTest({ state: 'idle' });
            }}
            hint={
              <>
                Powers realtime voice and script writing.{' '}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-neutral-900 underline underline-offset-2">
                  Get a key <ExternalLink className="h-3 w-3" />
                </a>
              </>
            }
          />
          <div className="flex items-center gap-3">
            <button type="button" onClick={testGemini} className="vo-btn-secondary h-8 text-xs" disabled={test.state === 'testing'}>
              {test.state === 'testing' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Test key'}
            </button>
            {test.message && (
              <span className={`text-xs ${test.state === 'ok' ? 'text-emerald-600' : 'text-red-600'}`}>{test.message}</span>
            )}
          </div>
        </div>

        <div className="border-t border-[var(--vo-line)] pt-5 grid gap-5">
          <KeyField label="Groq API key" placeholder="gsk_…" value={keys.groqApiKey || ''} onChange={(v) => update({ groqApiKey: v })} hint="Optional. Fast LLM for flow-builder nodes." />
          <KeyField label="Deepgram API key" placeholder="Deepgram key" value={keys.deepgramApiKey || ''} onChange={(v) => update({ deepgramApiKey: v })} hint="Optional. Speech-to-text for flow-builder nodes." />
          <KeyField label="MiniMax API key" placeholder="MiniMax key" value={keys.minimaxApiKey || ''} onChange={(v) => update({ minimaxApiKey: v })} hint="Optional. Text-to-speech and voice cloning." />
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-[var(--vo-surface-2)] px-3.5 py-3 text-xs text-[var(--vo-muted)]">
          <ShieldCheck className="h-4 w-4 shrink-0 mt-px text-emerald-600" />
          Keys stay in this browser's local storage and are sent only to the provider they belong to. Don't use this on a shared computer.
        </div>
      </section>

      <div className="flex items-center justify-between">
        <button type="button" onClick={clearAll} className="inline-flex items-center gap-1.5 text-sm text-[var(--vo-muted)] hover:text-red-600">
          <Trash2 className="h-4 w-4" /> Remove saved keys
        </button>
        <button type="button" onClick={save} className="vo-btn-primary min-w-[120px]">
          {saved ? (<><Check className="h-4 w-4" /> Saved</>) : 'Save changes'}
        </button>
      </div>
    </div>
  );
};

export default Settings;
