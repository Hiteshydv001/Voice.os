import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Loader2, Database } from 'lucide-react';

export const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isSignedIn, loading, syncError, logout } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--vo-bg)] flex items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-neutral-400" />
      </div>
    );
  }

  if (!isSignedIn) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (syncError) {
    return (
      <div className="min-h-screen bg-[var(--vo-bg)] flex items-center justify-center px-4">
        <div className="vo-card p-6 max-w-md">
          <div className="flex items-start gap-3">
            <div className="vo-icon-tile"><Database className="h-4 w-4" /></div>
            <div>
              <h1 className="font-medium">You’re signed in, but your data can’t load</h1>
              <p className="text-sm text-[var(--vo-muted)] mt-1">{syncError}</p>
              <p className="text-sm text-[var(--vo-muted)] mt-2">
                In the Clerk dashboard, open <b>Integrations → Firebase</b>, enable it and upload your Firebase service account key.
              </p>
              <div className="flex gap-2 mt-4">
                <button onClick={() => window.location.reload()} className="vo-btn-primary">Try again</button>
                <button onClick={logout} className="vo-btn-secondary">Sign out</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
