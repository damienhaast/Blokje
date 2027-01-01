import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist/wght.css';
import './style.css';
import { App } from './App.tsx';
import { Vraag, vraag } from './Kies.tsx';
import { getMeta, init, openItem, getData, setUi, toast, VIEWS, type View } from './store.ts';
import { join, startSync } from './sync.ts';

await init();
await startSync();
const html = document.documentElement;
html.classList.add('start'); setTimeout(() => html.classList.remove('start'), 900);
createRoot(document.getElementById('root')!).render(<><App /><Vraag /></>);

const q = new URLSearchParams(location.search), code = location.hash.match(/^#koppel=([A-Z0-9]{8})$/)?.[1];
if (location.search || location.hash) history.replaceState(history.state, '', '/');
if (q.has('nieuw')) setUi({ quick: 'nieuw' });
const v = q.get('view') as View; if (VIEWS.includes(v)) setUi({ view: v });
const show = (id: string | null) => { if (id && getData().byId.has(id)) openItem(id); };
show(q.get('open'));
if (code && await getMeta('token')) toast('Je bent hier al ingelogd');
else if (code) void vraag({ title: 'Dit apparaat koppelen?', text: 'Daarna zie je hier alles van je account.', yes: 'Koppel' }).then(ok => ok ? join(code).then(() => toast('Gekoppeld'), e => toast(e.message)) : undefined);
// Android: staat de app er nog met een tijdbalk op, of kwam die terug, ga dan bij een tik naar volledig scherm.
if (/Android/.test(navigator.userAgent)) addEventListener('pointerup', () => {
  if (matchMedia('(display-mode: standalone)').matches && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
}, true);
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js');
  navigator.serviceWorker.addEventListener('message', e => show(e.data?.open));
}
