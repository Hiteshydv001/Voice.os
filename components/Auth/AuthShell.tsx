import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { Logo } from '../Logo';

export const AuthShell: React.FC<{
  title: string;
  subtitle: string;
  error?: string;
  footer: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, error, footer, children }) => (
  <div className="min-h-screen bg-[var(--vo-bg)] relative flex flex-col">
    <div className="absolute inset-0 vo-dots pointer-events-none" />
    <header className="relative px-6 h-16 flex items-center">
      <Link to="/">
        <Logo />
      </Link>
    </header>
    <div className="relative flex-1 flex items-center justify-center px-4 pb-16">
      <div className="w-full max-w-[380px] vo-fade-up">
        <div className="text-center mb-6">
          <h1 className="text-[26px] font-medium tracking-[-0.03em]">{title}</h1>
          <p className="text-sm text-[var(--vo-muted)] mt-1">{subtitle}</p>
        </div>
        <div className="vo-card p-6">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-px" />
              {error}
            </div>
          )}
          {children}
        </div>
        <p className="text-center text-[13px] text-[var(--vo-muted)] mt-5">{footer}</p>
      </div>
    </div>
  </div>
);

export const GoogleButton: React.FC<{ onClick: () => void; disabled?: boolean; label: string }> = ({ onClick, disabled, label }) => (
  <button type="button" onClick={onClick} disabled={disabled} className="vo-btn-secondary w-full h-10">
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
    {label}
  </button>
);

export const Divider: React.FC = () => (
  <div className="flex items-center gap-3 my-4 text-xs text-[var(--vo-faint)]">
    <div className="h-px flex-1 bg-[var(--vo-line)]" />
    or
    <div className="h-px flex-1 bg-[var(--vo-line)]" />
  </div>
);

export const Field: React.FC<{ label: string } & React.InputHTMLAttributes<HTMLInputElement>> = ({ label, ...props }) => (
  <div>
    <label className="block text-[13px] font-medium mb-1.5">{label}</label>
    <input {...props} className="vo-input" />
  </div>
);

/** Turn a Firebase Google sign-in error into a message that says what to do. */
export function googleError(err: any): string {
  const code: string = err?.code || '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return `This domain (${window.location.hostname}) isn't authorized for sign-in. Add it in Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/operation-not-allowed':
      return 'Google sign-in is turned off for this project. Enable it in Firebase Console → Authentication → Sign-in method.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return 'The Google sign-in window was closed before finishing.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Couldn’t reach Google. Check your connection and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account with this email already exists. Sign in with email and password instead.';
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return 'The Firebase API key for this deployment is missing or invalid. Check the VITE_FIREBASE_* environment variables.';
    case 'auth/internal-error':
      return 'Firebase returned an internal error. Check that this domain is authorized and the Firebase env vars match your project.';
    default:
      return `Google sign-in failed${code ? ` (${code})` : ''}. Try again.`;
  }
}
