import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ClerkProvider } from '@clerk/react';
import { KeyRound } from 'lucide-react';
import { Logo } from '../Logo';

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

/** Clerk's hosted components, styled to match the rest of the app. */
const appearance = {
  options: {
    // Development instances otherwise stamp "Development mode" on every card.
    unsafe_disableDevelopmentModeWarnings: true,
  },
  variables: {
    colorPrimary: '#3a71f2',
    colorText: '#171717',
    colorTextSecondary: '#6b6b70',
    colorBackground: '#fcfcfb',
    colorInputBackground: '#ffffff',
    borderRadius: '10px',
    fontFamily: 'Geist, ui-sans-serif, system-ui, sans-serif',
    fontSize: '14px',
  },
  elements: {
    rootBox: 'w-full',
    cardBox: 'w-full shadow-[0_0_0_1px_rgba(0,0,0,.06),0_1px_2px_rgba(0,0,0,.04),0_8px_24px_-12px_rgba(0,0,0,.12)] rounded-2xl',
    card: 'shadow-none',
    // The page header already shows the logo and title.
    logoBox: 'hidden',
    headerTitle: 'hidden',
    headerSubtitle: 'hidden',
    formButtonPrimary:
      'bg-gradient-to-b from-[#5b93ff] to-[#3a71f2] border border-[#2f5fd8] shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_1px_2px_rgba(0,0,0,.3)] normal-case text-[13px] font-medium',
    socialButtonsBlockButton: 'border-[rgba(0,0,0,.14)] normal-case',
    footerActionLink: 'text-neutral-900 font-medium',
  },
};

export const ClerkWithRouter: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();

  if (!PUBLISHABLE_KEY) return <MissingClerkKey />;

  return (
    <ClerkProvider
      publishableKey={PUBLISHABLE_KEY}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      signInUrl="/login"
      signUpUrl="/signup"
      signInFallbackRedirectUrl="/app/dashboard"
      signUpFallbackRedirectUrl="/app/dashboard"
      afterSignOutUrl="/"
      appearance={appearance}
    >
      {children}
    </ClerkProvider>
  );
};

const MissingClerkKey: React.FC = () => (
  <div className="min-h-screen bg-[var(--vo-bg)] flex flex-col items-center justify-center px-4 text-center">
    <Logo />
    <div className="vo-card p-6 mt-6 max-w-md text-left">
      <div className="flex items-start gap-3">
        <div className="vo-icon-tile"><KeyRound className="h-4 w-4" /></div>
        <div>
          <h1 className="font-medium">Sign-in isn’t configured</h1>
          <p className="text-sm text-[var(--vo-muted)] mt-1">
            Set <code className="text-[13px]">VITE_CLERK_PUBLISHABLE_KEY</code> to your Clerk publishable key (Clerk dashboard → API keys) and rebuild.
          </p>
        </div>
      </div>
    </div>
  </div>
);
