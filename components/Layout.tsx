import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Settings, LogOut, Activity, ChevronDown, UserRound } from 'lucide-react';
import { Logo } from './Logo';

const NAV = [
  { label: 'Dashboard', path: '/app/dashboard' },
  { label: 'Agents', path: '/app/agents' },
  { label: 'Flow builder', path: '/app/visual-builder' },
  { label: 'Voices', path: '/app/voice-cloning' },
  { label: 'Leads', path: '/app/leads' },
  { label: 'Campaigns', path: '/app/campaigns' },
  { label: 'Calls', path: '/app/call-history' },
  { label: 'Demos', path: '/app/demos' },
];

const Layout: React.FC = () => {
  const { logout, currentUser, openAccount } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Keep the active tab visible on narrow screens.
  useEffect(() => {
    setMenuOpen(false);
    const active = tabsRef.current?.querySelector('[aria-current="page"]') as HTMLElement | null;
    active?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Failed to log out', error);
    }
  };

  const email = currentUser?.email || '';
  const initials = (email.split('@')[0] || 'U').slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-[var(--vo-bg)]">
      <header className="sticky top-0 z-30 bg-[var(--vo-bg)]/80 backdrop-blur-md border-b border-[var(--vo-line)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-4">
          <Link to="/app/dashboard" className="shrink-0">
            <Logo />
          </Link>

          <nav ref={tabsRef} className="flex-1 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="flex items-center gap-0.5 w-max">
              {NAV.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `px-3 h-8 inline-flex items-center rounded-lg text-[13px] transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-white text-neutral-900 shadow-[0_0_0_1px_rgba(0,0,0,.06),0_1px_2px_rgba(0,0,0,.05)]'
                        : 'text-[var(--vo-muted)] hover:text-neutral-900'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen((o) => !o)}
                className="flex items-center gap-1 h-8 pl-1 pr-1.5 rounded-full hover:bg-black/5 transition-colors"
                aria-label="Account menu"
              >
                <span className="h-7 w-7 rounded-full bg-white text-[11px] font-medium flex items-center justify-center shadow-[0_0_0_1px_rgba(0,0,0,.08)]">
                  {initials}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--vo-faint)]" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-60 vo-card p-1.5 vo-fade-up">
                  <div className="px-2.5 py-2 text-xs text-[var(--vo-muted)] truncate">{email}</div>
                  <div className="h-px bg-[var(--vo-line)] my-1" />
                  <button
                    onClick={() => { setMenuOpen(false); openAccount(); }}
                    className="w-full flex items-center gap-2.5 px-2.5 h-9 rounded-lg text-[13px] text-neutral-700 hover:bg-black/5"
                  >
                    <UserRound className="h-4 w-4 text-[var(--vo-muted)]" />
                    Manage account
                  </button>
                  <MenuLink to="/app/settings" icon={Settings} label="Settings & API keys" />
                  <MenuLink to="/app/activity" icon={Activity} label="Usage & activity" />
                  <div className="h-px bg-[var(--vo-line)] my-1" />
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-2.5 h-9 rounded-lg text-[13px] text-neutral-700 hover:bg-black/5"
                  >
                    <LogOut className="h-4 w-4 text-[var(--vo-muted)]" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
};

const MenuLink: React.FC<{ to: string; icon: React.ElementType; label: string }> = ({ to, icon: Icon, label }) => (
  <NavLink
    to={to}
    className={({ isActive }) =>
      `flex items-center gap-2.5 px-2.5 h-9 rounded-lg text-[13px] ${isActive ? 'bg-black/5 text-neutral-900' : 'text-neutral-700 hover:bg-black/5'}`
    }
  >
    <Icon className="h-4 w-4 text-[var(--vo-muted)]" />
    {label}
  </NavLink>
);

export default Layout;
