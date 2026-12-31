import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist/wght.css';
import './style.css';
import { App } from './App.tsx';
import { getMeta, init, openItem, getData, setUi, toast, VIEWS, type View } from './store.ts';
import { join, startSync } from './sync.ts';

await init();
await startSync();
createRoot(document.getElementById('root')!).render(<App />);

const q = new URLSearchParams(location.search), code = location.hash.match(/^#koppel=([A-Z0-9]{8})$/)?.[1];
if (location.search || location.hash) history.replaceState(history.state, '', '/');
if (q.has('nieuw')) setUi({ quick: 'nieuw' });
const v = q.get('view') as View; if (VIEWS.includes(v)) setUi({ view: v });
const show = (id: string | null) => { if (id && getData().byId.has(id)) openItem(id); };
show(q.get('open'));
if (code && await getMeta('token')) toast('Je bent hier al ingelogd');
else if (code && confirm('Dit apparaat koppelen aan je andere Blokje?')) join(code).then(() => toast('Gekoppeld'), e => toast(e.message));
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js');
  navigator.serviceWorker.addEventListener('message', e => show(e.data?.open));
}
