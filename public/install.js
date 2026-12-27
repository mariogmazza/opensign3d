// Standalone install control. Capture the browser's install offer before
// the app boots (IndexedDB restoration may take longer). No kernel import.
(() => {
  let offer = null;
  let installing = false;
  let installedHere = false;
  const standalone = window.matchMedia('(display-mode: standalone)');
  const installed = () => installedHere || standalone.matches || navigator.standalone === true;
  const notify = () => window.dispatchEvent(new Event('os3d-install-change'));
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    offer = event;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    installing = false;
    installedHere = true;
    notify();
  });
  standalone.addEventListener?.('change', notify);

  class InstallControl extends HTMLElement {
    connectedCallback() {
      if (this.button) return;
      this.button = document.createElement('button');
      this.button.type = 'button';
      this.button.className = 'chip';
      this.button.textContent = 'Install OpenSign3D';
      this.button.setAttribute('aria-expanded', 'false');
      this.status = document.createElement('p');
      this.status.className = 'lede';
      this.status.id = 'os3d-install-status';
      this.button.setAttribute('aria-controls', this.status.id);
      this.status.hidden = true;
      this.status.setAttribute('role', 'status');
      this.append(this.button, this.status);
      this.refresh = () => {
        this.hidden = installed();
        this.button.disabled = installing;
      };
      this.button.addEventListener('click', async () => {
        if (offer && !installing) {
          const prompt = offer;
          offer = null;
          installing = true;
          notify();
          try {
            await prompt.prompt();
            const choice = await prompt.userChoice;
            if (choice.outcome === 'accepted') {
              this.show('Installation accepted. Look for OpenSign3D in your apps or Start menu.');
            } else {
              this.show('Installation cancelled. You can install later using your browser menu.');
            }
          } catch {
            this.show(this.instructions());
          } finally {
            installing = false;
            notify();
          }
        } else {
          this.show(this.instructions());
        }
      });
      window.addEventListener('os3d-install-change', this.refresh);
      this.refresh();
    }
    disconnectedCallback() {
      window.removeEventListener('os3d-install-change', this.refresh);
      // Preact may reconnect the element; recreate its controls on re-entry.
      this.replaceChildren();
      this.button = null;
    }
    show(message) {
      this.status.textContent = message;
      this.status.hidden = false;
      this.button.setAttribute('aria-expanded', 'true');
    }
    instructions() {
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (ios) {
        return 'In Safari, tap Share, then Add to Home Screen. Open OpenSign3D from your home screen.';
      }
      return 'Open the browser menu and choose Install app or Add to home screen, if available. Chrome or Edge supports installation. First load the app online for offline use.';
    }
  }
  customElements.define('os3d-install', InstallControl);
})();
