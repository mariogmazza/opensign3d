// Loaded synchronously in the head, before the editor or its dependencies.
// Capture the one-shot browser event even when WebGL is never initialized.
(() => {
  let prompt = null, installed = false, busy = false;
  const standalone = () => navigator.standalone === true ||
    matchMedia('(display-mode: standalone)').matches;
  const byId = id => document.getElementById(id);
  const buttons = () => [byId('launchInstall'), byId('installBtn')].filter(Boolean);
  const paint = () => {
    for (const button of buttons()) {
      button.hidden = standalone() || installed;
      button.disabled = busy;
      button.textContent = prompt ? 'Install OpenSign3D' : 'How to install';
    }
    const status = byId('installStatus');
    if (status) status.textContent = standalone() ? 'Running as an installed app.' : installed ? 'App installed. Launch it from your device’s app menu.' : '';
  };
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    if (!standalone() && !installed) prompt = event;
    paint();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    prompt = null;
    paint();
  });
  matchMedia('(display-mode: standalone)').addEventListener?.('change', paint);

  async function install() {
    if (standalone() || installed || busy) return;
    const pending = prompt;
    if (!pending) {
      const help = byId('installHelp');
      // The editor uses the same instructions via an in-page dialog.
      if (help && !help.open) help.showModal();
      return;
    }
    busy = true;
    prompt = null; // The event can only be used once.
    paint();
    try {
      await pending.prompt();
      await pending.userChoice; // appinstalled, not acceptance alone, confirms installation.
    } catch {
      const help = byId('installHelp');
      if (help && !help.open) help.showModal();
    } finally {
      busy = false;
      paint();
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    for (const button of buttons()) button.addEventListener('click', install);
    paint();
    const status = byId('offlineStatus');
    const report = message => { if (status) status.textContent = message; };
    if (!window.isSecureContext || !('serviceWorker' in navigator)) {
      report('Offline setup requires HTTPS (or localhost) and a supported browser.');
      return;
    }
    const ready = () => {
      const controller = navigator.serviceWorker.controller;
      if (!controller) return;
      // Never claim offline readiness for an old worker or a partially installed shell.
      const channel = new MessageChannel();
      const timer = setTimeout(() => {
        channel.port1.close();
        if (status?.textContent.startsWith('Preparing')) report('Offline readiness is not confirmed. Reconnect and reload to retry.');
      }, 5000);
      channel.port1.onmessage = ({data}) => {
        clearTimeout(timer);
        channel.port1.close();
        if (data?.type !== 'os3d-release' || status?.textContent.startsWith('Update ready.')) return;
        if (data.local && data.release === document.documentElement.dataset.release) {
          report('Offline app ready. Bundled fonts and tools are available without internet.');
        } else if (!data.local) {
          report('App shell cached. Use the offline build for bundled dependencies.');
        }
      };
      controller.postMessage({type:'os3d-release'}, [channel.port2]);
    };
    function track(reg) {
      const waiting = () => report('Update ready. Save your work, close all OpenSign3D tabs and app windows, then reopen.');
      let updateWaiting = false;
      const markWaiting = () => { updateWaiting = true; waiting(); };
      if (reg.waiting) markWaiting();
      const observe = () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) markWaiting();
          if (worker.state === 'redundant' && !navigator.serviceWorker.controller)
            report('Offline setup did not finish. Reconnect and reload to retry.');
        });
      };
      reg.addEventListener('updatefound', observe);
      if (reg.installing) observe();
      // An installed update waits for every previous client to close; there is
      // deliberately no automatic reload or forced activation.
      navigator.serviceWorker.addEventListener('controllerchange', () => { updateWaiting = false; ready(); });
      if (!updateWaiting) ready();
    }
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(track)
      .catch(() => report('Offline setup failed. Reconnect and reload to retry.'));
  }, { once: true });
})();
