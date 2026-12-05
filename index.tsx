import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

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
