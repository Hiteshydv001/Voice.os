import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { installBackendAuth } from './services/backendAuth';

// Attach the signed-in user's Clerk session token to backend requests.
installBackendAuth();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

// The app used hash URLs (/#/login) before; keep old links and bookmarks working
// by turning them into clean paths (/login) before the router starts.
const upgradeHashUrl = () => {
  if (!window.location.hash.startsWith('#/')) return false;
  window.history.replaceState(null, '', window.location.hash.slice(1) || '/');
  return true;
};
upgradeHashUrl();
// An old "#/..." link followed while the app is open: rewrite it and tell the router.
window.addEventListener('hashchange', () => {
  if (upgradeHashUrl()) window.dispatchEvent(new PopStateEvent('popstate'));
});

// Log stray errors instead of replacing the whole app with an error screen:
// one failed websocket or extension script shouldn't take the UI down.
window.addEventListener('error', (e) => {
  if (e.message?.includes('ResizeObserver loop')) return;
  console.error('Unhandled error:', e.error || e.message);
});
window.addEventListener('unhandledrejection', (e) => {
  console.error('Unhandled promise rejection:', e.reason);
});

createRoot(rootElement).render(<App />);
