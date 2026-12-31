import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './story.css';
import './town.css';
import { runClock } from './app/clock.ts';
import { App } from './App.tsx';
import { closeAll, getApp, open, saveNow, set } from './app/store.ts';

runClock(() => getApp().game);
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
/** `#open=<address>` opens a screen by its address, for screenshots and visual previews. It can only show screens, never act. */
addEventListener('hashchange', () => { const m = /^#open=(.*)$/.exec(location.hash); if (m && getApp().game) { closeAll(); if (m[1]) open(decodeURIComponent(m[1])); } });
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  let reloading = false; const hadOne = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadOne || reloading) return; reloading = true; void (getApp().game ? saveNow() : Promise.resolve()).then(() => location.reload()); });
  void navigator.serviceWorker.register('./sw.js').then((r) => { const see = (w: ServiceWorker | null) => w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) set({ updateReady: true }); }); if (r.waiting && navigator.serviceWorker.controller) set({ updateReady: true }); r.addEventListener('updatefound', () => see(r.installing)); }).catch(() => { /* The game still runs. It just needs a connection to start. */ });
}
