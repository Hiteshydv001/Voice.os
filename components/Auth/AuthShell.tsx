import React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../Logo';

/** Page frame for Clerk's sign-in / sign-up components. */
export const AuthShell: React.FC<{
  title: string;
  subtitle: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => (
  <div className="min-h-screen bg-[var(--vo-bg)] relative flex flex-col">
    <div className="absolute inset-0 vo-dots pointer-events-none" />
    <header className="relative px-6 h-16 flex items-center">
      <Link to="/">
        <Logo />
      </Link>
    </header>
    <div className="relative flex-1 flex items-center justify-center px-4 pb-16">
      <div className="w-full max-w-[400px] vo-fade-up">
        <div className="text-center mb-6">
          <h1 className="text-[26px] font-medium tracking-[-0.03em]">{title}</h1>
          <p className="text-sm text-[var(--vo-muted)] mt-1">{subtitle}</p>
        </div>
        <div className="flex justify-center">{children}</div>
      </div>
    </div>
  </div>
);
