import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const script = readFileSync(new URL('../public/install.js', import.meta.url), 'utf8');

class Element extends EventTarget {
  children: Element[] = [];
  hidden = false;
  disabled = false;
  textContent = '';
  attributes = new Map<string, string>();
  setAttribute(key: string, value: string) { this.attributes.set(key, value); }
  append(...children: Element[]) { this.children.push(...children); }
  replaceChildren() { this.children = []; }
}

function setup({ ios = false, standalone = false } = {}) {
  const window = new EventTarget();
  const mode = new EventTarget() as EventTarget & { matches: boolean };
  mode.matches = standalone;
  Object.assign(window, { matchMedia: () => mode });
  let Constructor: new () => Element & { connectedCallback(): void; disconnectedCallback(): void };
  runInNewContext(script, {
    window, Event, HTMLElement: Element,
    document: { createElement: () => new Element() },
    navigator: { userAgent: ios ? 'iPhone' : 'Linux Chrome', platform: 'Linux', maxTouchPoints: 0 },
    customElements: { define: (_name: string, ctor: typeof Constructor) => { Constructor = ctor; } },
  });
  const mount = () => {
    const element = new Constructor();
    element.connectedCallback();
    return { element, button: element.children[0]!, status: element.children[1]! };
  };
  return { window, mount };
}

describe('install control', () => {
  it('captures the native offer before the application is mounted and invokes it once', async () => {
    const { window, mount } = setup();
    const prompt = vi.fn(async () => {});
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt, userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    window.dispatchEvent(offer);
    expect(offer.defaultPrevented).toBe(true);
    const { button, status } = mount();
    button.dispatchEvent(new Event('click'));
    await vi.waitFor(() => expect(status.textContent).toContain('Installation accepted'));
    expect(prompt).toHaveBeenCalledOnce();
    button.dispatchEvent(new Event('click'));
    expect(prompt).toHaveBeenCalledOnce();
    expect(status.textContent).toContain('browser menu');
  });
  it('gives specific iPhone/iPad instructions when no prompt is offered', () => {
    const { mount } = setup({ ios: true });
    const { button, status } = mount();
    button.dispatchEvent(new Event('click'));
    expect(status.hidden).toBe(false);
    expect(status.textContent).toContain('Add to Home Screen');
  });
  it('hides the action when standalone or after the browser reports installation', () => {
    expect(setup({ standalone: true }).mount().element.hidden).toBe(true);
    const { mount, window } = setup();
    const { element } = mount();
    expect(element.hidden).toBe(false);
    window.dispatchEvent(new Event('appinstalled'));
    expect(element.hidden).toBe(true);
  });
});
