import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Check, ChevronDown, Phone, Upload, Wand2, BarChart3, AudioLines, Mic, KeyRound, Workflow, PhoneCall, Play,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Logo, BRAND } from './Logo';

const STEPS = [
  { icon: Wand2, title: 'Describe your agent', text: 'Set the tone, the product and the goal. Gemini writes the opening, objection handling and close.' },
  { icon: Mic, title: 'Test it out loud', text: 'Talk to it in your browser with realtime voice. Interrupt it and it stops to listen.' },
  { icon: Upload, title: 'Add your leads', text: 'Import a CSV or add people one at a time. Duplicates and bad numbers are filtered out.' },
  { icon: PhoneCall, title: 'Run the campaign', text: 'Calls go out through Twilio. Transcripts, recordings and outcomes land in your dashboard.' },
];

const FEATURES = [
  { icon: AudioLines, title: 'Realtime voice', text: 'Speech-to-speech with Gemini Live or OpenAI Realtime. No robotic gaps between turns.' },
  { icon: KeyRound, title: 'Bring your own keys', text: 'Paste your Gemini key in Settings and pay the provider directly. Platform keys work too.' },
  { icon: Workflow, title: 'Visual flow builder', text: 'Chain speech-to-text, LLM and text-to-speech nodes when you need full control.' },
  { icon: BarChart3, title: 'Outcomes, not just calls', text: 'Every call is logged with duration, sentiment and recording, per campaign.' },
];

const PLANS = [
  { name: 'Bootstrap', price: '$499', period: '/mo', features: ['1 agent', '500 calls / month', 'Basic analytics', 'Email support'], cta: 'Get started' },
  { name: 'Scale', price: '$1,299', period: '/mo', features: ['5 agents', 'Unlimited calls*', 'Realtime transcription', 'CRM integration'], cta: 'Get started', featured: true },
  { name: 'Enterprise', price: 'Custom', period: '', features: ['Custom voice cloning', 'On-premise deployment', 'Dedicated engineer', '99.99% SLA'], cta: 'Talk to us' },
];

const FAQ = [
  { q: 'Can I interrupt the agent while it’s talking?', a: 'Yes. With realtime voice the agent stops as soon as you start speaking, then answers what you said.' },
  { q: 'Do I need my own API keys?', a: 'No, but you can. Add a Gemini key under Settings → API keys to use your own quota for realtime voice and script writing.' },
  { q: 'Do I need my own Twilio account?', a: 'For Bootstrap you can use shared infrastructure. For Scale and above we recommend connecting your own Twilio account.' },
  { q: 'What languages are supported?', a: 'English, Spanish, French, German and Portuguese today.' },
];

const TRANSCRIPT = [
  { who: 'agent', text: 'Hi Priya, this is Maya from Northwind. Got a minute?' },
  { who: 'user', text: 'Sure, but I’m between meetings.' },
  { who: 'agent', text: 'I’ll be quick. Would a 15-minute demo on Thursday work?' },
];

const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { isSignedIn: currentUser } = useAuth();
  const [faqOpen, setFaqOpen] = useState<number | null>(0);
  const start = () => navigate(currentUser ? '/app/dashboard' : '/signup');

  return (
    <div className="min-h-screen bg-[var(--vo-bg)] text-neutral-900 overflow-x-hidden">
      {/* Nav */}
      <header className="sticky top-0 z-40 bg-[var(--vo-bg)]/75 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <Link to="/"><Logo /></Link>
          <nav className="hidden md:flex items-center gap-1 rounded-full bg-[var(--vo-surface)] px-1.5 py-1 shadow-[0_0_0_1px_rgba(0,0,0,.07),0_1px_2px_rgba(0,0,0,.03)]">
            {[
              ['How it works', '#how'],
              ['Features', '#features'],
              ['Demo', '#demo'],
              ['Pricing', '#pricing'],
              ['FAQ', '#faq'],
            ].map(([label, href]) => (
              <a key={href} href={href} onClick={(e) => { e.preventDefault(); document.querySelector(href)?.scrollIntoView({ behavior: 'smooth' }); }}
                className="px-3.5 h-8 inline-flex items-center rounded-full text-[13px] text-neutral-600 hover:text-neutral-900 hover:bg-black/[.04] transition-colors">
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {!currentUser && (
              <Link to="/login" className="hidden sm:inline-flex h-9 px-3 items-center text-[13px] text-neutral-600 hover:text-neutral-900">Sign in</Link>
            )}
            <button onClick={start} className="vo-btn-primary">
              {currentUser ? 'Open app' : 'Get started'} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="absolute inset-0 vo-dots pointer-events-none" />
        <div className="relative max-w-4xl mx-auto px-5 pt-16 sm:pt-24 pb-14 text-center">
          <a href="#demo" onClick={(e) => { e.preventDefault(); document.querySelector('#demo')?.scrollIntoView({ behavior: 'smooth' }); }} className="vo-pill vo-fade-up hover:shadow-[0_0_0_1px_rgba(0,0,0,.12)] transition-shadow">
            <span className="rounded-full bg-neutral-900 text-white text-[11px] font-medium px-2 py-0.5">New</span>
            Realtime voice with Gemini Live
            <ArrowRight className="h-3.5 w-3.5 text-neutral-500" />
          </a>
          <h1 className="mt-7 text-[44px] sm:text-[68px] leading-[1.02] tracking-[-0.055em] font-normal vo-fade-up" style={{ animationDelay: '60ms' }}>
            Voice agents that call.
            <br />
            <span className="text-[#a1a1a8]">
              And actually <span className="text-[var(--vo-orange)]">listen</span>.
            </span>
          </h1>
          <p className="mt-6 text-[17px] leading-relaxed text-neutral-600 max-w-xl mx-auto vo-fade-up" style={{ animationDelay: '120ms' }}>
            {BRAND} writes the <span className="vo-dashed">script</span>, talks to your leads in a natural voice, handles
            interruptions, and books the <span className="vo-dashed">meeting</span>.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 vo-fade-up" style={{ animationDelay: '180ms' }}>
            <button onClick={start} className="vo-btn-primary vo-btn-lg">Get started <ArrowRight className="h-4 w-4" /></button>
            <a href="#demo" onClick={(e) => { e.preventDefault(); document.querySelector('#demo')?.scrollIntoView({ behavior: 'smooth' }); }} className="vo-btn-secondary vo-btn-lg">
              Watch the demo
            </a>
          </div>
          <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] text-neutral-600 vo-fade-up" style={{ animationDelay: '220ms' }}>
            {['Free to start', 'Bring your own API key', 'Interruptible, realtime voice'].map((t) => (
              <li key={t} className="inline-flex items-center gap-1.5">
                <span className="h-4 w-4 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center"><Check className="h-2.5 w-2.5" strokeWidth={3} /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        {/* Product preview */}
        <div className="relative max-w-5xl mx-auto px-5 pb-20 vo-fade-up" style={{ animationDelay: '280ms' }}>
          <div className="rounded-[20px] bg-[var(--vo-surface-2)] p-2 shadow-[0_0_0_1px_rgba(0,0,0,.06),0_30px_60px_-30px_rgba(0,0,0,.25)]">
            <div className="rounded-[14px] bg-white overflow-hidden shadow-[0_0_0_1px_rgba(0,0,0,.05)]">
              <div className="flex items-center gap-4 px-4 h-12 border-b border-[var(--vo-line)]">
                <Logo className="text-[13px]" />
                <div className="hidden sm:flex items-center gap-1 text-[12px] text-neutral-500">
                  <span className="px-2.5 py-1 rounded-md bg-[var(--vo-surface-2)] text-neutral-900">Agents</span>
                  <span className="px-2.5 py-1">Leads</span>
                  <span className="px-2.5 py-1">Campaigns</span>
                  <span className="px-2.5 py-1">Calls</span>
                </div>
                <span className="ml-auto h-6 w-6 rounded-full bg-[var(--vo-surface-2)] text-[10px] flex items-center justify-center">AK</span>
              </div>
              <div className="grid md:grid-cols-[1fr_260px] text-left">
                <div className="p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">Live test call</p>
                      <p className="text-[13px] text-neutral-500">Maya · Friendly · Book a demo</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 text-[12px] px-2.5 py-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Listening
                    </span>
                  </div>
                  <div className="mt-5 space-y-2.5">
                    {TRANSCRIPT.map((l, i) => (
                      <div key={i} className={`flex ${l.who === 'user' ? 'justify-end' : ''}`}>
                        <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-[13px] ${l.who === 'user' ? 'bg-neutral-900 text-white rounded-br-md' : 'bg-[var(--vo-surface-2)] rounded-bl-md'}`}>
                          {l.text}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-5 flex items-center gap-1 h-8">
                    {Array.from({ length: 48 }).map((_, i) => (
                      <span key={i} className="w-1 rounded-full bg-[var(--vo-accent)]/70" style={{ height: `${20 + Math.abs(Math.sin(i * 0.7)) * 80}%`, opacity: 0.35 + Math.abs(Math.cos(i * 0.4)) * 0.65 }} />
                    ))}
                  </div>
                </div>
                <aside className="border-t md:border-t-0 md:border-l border-[var(--vo-line)] p-5 bg-[var(--vo-surface)]">
                  <p className="text-[12px] font-medium text-neutral-500 mb-3">This week</p>
                  {[
                    ['Calls placed', '1,284'],
                    ['Connected', '61%'],
                    ['Meetings booked', '87'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between py-2 text-[13px]">
                      <span className="text-neutral-600">{k}</span>
                      <span className="font-medium tabular-nums">{v}</span>
                    </div>
                  ))}
                  <div className="mt-3 rounded-xl bg-white p-3 shadow-[0_0_0_1px_rgba(0,0,0,.06)]">
                    <p className="text-[12px] text-neutral-500">Next up</p>
                    <p className="text-[13px] font-medium mt-0.5">Q1 outbound · 240 leads</p>
                    <div className="mt-2 h-1.5 rounded-full bg-[var(--vo-surface-2)] overflow-hidden">
                      <div className="h-full w-[38%] bg-gradient-to-r from-[#5b93ff] to-[#3a71f2]" />
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          </div>
          <p className="text-center text-[12px] text-neutral-400 mt-3">Illustrative preview</p>
        </div>
      </section>

      {/* How it works */}
      <Section id="how" eyebrow="How it works" title="From idea to a ringing phone" subtitle="Four steps. Most teams place their first test call in under ten minutes.">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STEPS.map((s, i) => (
            <div key={s.title} className="vo-panel p-5">
              <div className="flex items-center justify-between">
                <div className="vo-icon-tile"><s.icon className="h-4 w-4" /></div>
                <span className="text-[12px] text-neutral-400 tabular-nums">0{i + 1}</span>
              </div>
              <h3 className="mt-4 font-medium">{s.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-neutral-600">{s.text}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Features */}
      <Section id="features" eyebrow="Features" title="Built for calls that feel human">
        <div className="grid md:grid-cols-2 gap-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="vo-panel p-6 flex gap-4">
              <div className="vo-icon-tile"><f.icon className="h-4 w-4" /></div>
              <div>
                <h3 className="font-medium">{f.title}</h3>
                <p className="mt-1 text-[14px] leading-relaxed text-neutral-600">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Demo */}
      <Section id="demo" eyebrow="Demo" title="See a full walkthrough">
        <div className="rounded-[20px] bg-[var(--vo-surface-2)] p-2 shadow-[0_0_0_1px_rgba(0,0,0,.06)] max-w-4xl mx-auto">
          <div className="aspect-video rounded-[14px] overflow-hidden bg-black">
            <iframe
              className="w-full h-full"
              src="https://www.youtube.com/embed/5Cb7tLv5Rko"
              title={`${BRAND} product demo`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        </div>
        <div className="text-center mt-4">
          <a href="https://youtu.be/nrDoF9bg6jU" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] text-neutral-600 hover:text-neutral-900">
            <Play className="h-3.5 w-3.5" /> Watch the short intro too
          </a>
        </div>
      </Section>

      {/* Pricing */}
      <Section id="pricing" eyebrow="Pricing" title="Simple plans that scale with you">
        <div className="grid md:grid-cols-3 gap-4 max-w-5xl mx-auto">
          {PLANS.map((p) => (
            <div key={p.name} className={`rounded-[16px] p-6 flex flex-col ${p.featured ? 'bg-white shadow-[0_0_0_1.5px_var(--vo-accent),0_20px_40px_-24px_rgba(58,113,242,.5)]' : 'vo-panel'}`}>
              <div className="flex items-center justify-between">
                <h3 className="font-medium">{p.name}</h3>
                {p.featured && <span className="text-[11px] font-medium rounded-full bg-[var(--vo-accent)]/10 text-[var(--vo-accent)] px-2 py-0.5">Popular</span>}
              </div>
              <p className="mt-4 text-[36px] tracking-[-0.04em]">
                {p.price}
                <span className="text-[14px] text-neutral-500 tracking-normal">{p.period}</span>
              </p>
              <ul className="mt-5 space-y-2.5 flex-1">
                {p.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-[14px] text-neutral-700">
                    <Check className="h-4 w-4 text-emerald-600" /> {f}
                  </li>
                ))}
              </ul>
              <button onClick={start} className={`${p.featured ? 'vo-btn-primary' : 'vo-btn-secondary'} w-full mt-6`}>{p.cta}</button>
            </div>
          ))}
        </div>
      </Section>

      {/* FAQ */}
      <Section id="faq" eyebrow="FAQ" title="Questions, answered">
        <div className="max-w-2xl mx-auto vo-panel divide-y divide-[var(--vo-line)]">
          {FAQ.map((item, idx) => (
            <div key={item.q}>
              <button onClick={() => setFaqOpen(faqOpen === idx ? null : idx)} className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-medium">
                {item.q}
                <ChevronDown className={`h-4 w-4 text-neutral-400 shrink-0 transition-transform ${faqOpen === idx ? 'rotate-180' : ''}`} />
              </button>
              {faqOpen === idx && <p className="px-5 pb-4 -mt-1 text-[14px] leading-relaxed text-neutral-600">{item.a}</p>}
            </div>
          ))}
        </div>
      </Section>

      {/* CTA */}
      <section className="px-5 pb-20">
        <div className="relative max-w-5xl mx-auto rounded-[24px] bg-neutral-900 text-white px-6 py-14 text-center overflow-hidden">
          <div className="absolute inset-0 opacity-[.15]" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '14px 14px' }} />
          <div className="relative">
            <h2 className="text-[32px] sm:text-[40px] tracking-[-0.04em] leading-tight">
              Make your first call <span className="text-[var(--vo-orange)]">today</span>.
            </h2>
            <p className="mt-3 text-neutral-400 text-[15px]">Build an agent, talk to it, then let it dial.</p>
            <button onClick={start} className="vo-btn-primary vo-btn-lg mt-7">
              <Phone className="h-4 w-4" /> Get started free
            </button>
          </div>
        </div>
      </section>

      <footer className="border-t border-[var(--vo-line)]">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between text-[13px] text-neutral-500">
          <Logo className="text-[13px]" />
          <span>© {new Date().getFullYear()} {BRAND}</span>
        </div>
      </footer>
    </div>
  );
};

const Section: React.FC<{ id: string; eyebrow: string; title: string; subtitle?: string; children: React.ReactNode }> = ({ id, eyebrow, title, subtitle, children }) => (
  <section id={id} className="px-5 py-20 scroll-mt-16">
    <div className="max-w-6xl mx-auto">
      <div className="text-center mb-10">
        <p className="text-[13px] font-medium text-[var(--vo-accent)]">{eyebrow}</p>
        <h2 className="mt-2 text-[32px] sm:text-[40px] leading-tight tracking-[-0.045em]">{title}</h2>
        {subtitle && <p className="mt-3 text-neutral-600 text-[15px] max-w-xl mx-auto">{subtitle}</p>}
      </div>
      {children}
    </div>
  </section>
);

export default LandingPage;
