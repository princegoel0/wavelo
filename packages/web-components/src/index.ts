import { behavioralDataAttributes, configFromAttributes, ensureStyles, loaderAttributes, renderLoader } from '@wavelo/core';

// Configuration attributes and built-in behavioral data attributes are observed
// statically. Arbitrary consumer `data-*` attributes are handled by the host
// MutationObserver below.
const observedAttributes = [...loaderAttributes, ...behavioralDataAttributes];

const HTMLElementBase: typeof HTMLElement = typeof HTMLElement === 'undefined'
  ? class {} as unknown as typeof HTMLElement
  : HTMLElement;

/**
 * `<wavelo-loader type="ring" label="Loading">`. The stylesheet slice is added
 * to the document head once, so any number of elements shares it.
 */
export class WaveloLoaderElement extends HTMLElementBase {
  static observedAttributes = observedAttributes;

  /** Last markup that rendered cleanly, so a bad attribute cannot blank the loader. */
  private lastGood = '';
  private attributeObserver: MutationObserver | undefined;
  private renderPending = false;

  connectedCallback(): void {
    if (!this.style.display) {
      this.style.display = 'contents';
    }
    this.attributeObserver?.disconnect();
    if (typeof MutationObserver !== 'undefined') {
      this.attributeObserver = new MutationObserver((records) => {
        const dataChanged = records.some(({ attributeName }) =>
          attributeName?.startsWith('data-') && attributeName !== 'data-wavelo-error'
        );
        if (dataChanged) this.scheduleRender();
      });
      // Watch only host attributes, never the rendered descendants.
      this.attributeObserver.observe(this, { attributes: true });
    }
    // Upgrade and display initialization can queue work before the observer exists.
    this.renderPending = false;
    this.render();
  }

  attributeChangedCallback(): void {
    this.scheduleRender();
  }

  disconnectedCallback(): void {
    this.attributeObserver?.disconnect();
    this.attributeObserver = undefined;
    this.renderPending = false;
    this.replaceChildren();
  }

  private scheduleRender(): void {
    if (!this.isConnected || this.renderPending) return;
    this.renderPending = true;
    const observer = this.attributeObserver;
    queueMicrotask(() => {
      // A disconnect/reconnect invalidates work queued for the previous host lifecycle.
      if (!this.isConnected || this.attributeObserver !== observer) return;
      this.renderPending = false;
      this.render();
    });
  }

  private render(): void {
    const values: Record<string, string | undefined> = {};
    for (const attribute of observedAttributes) values[attribute] = this.getAttribute(attribute) ?? undefined;
    for (const attribute of this.attributes) {
      if (attribute.name.startsWith('data-') && attribute.name !== 'data-wavelo-error') values[attribute.name] = attribute.value;
    }
    try {
      const result = renderLoader(configFromAttributes(values));
      ensureStyles(result.css);
      this.lastGood = result.html;
      this.removeAttribute('data-wavelo-error');
      // The string comes from renderLoader, which escapes every configured value.
      this.innerHTML = this.lastGood;
    } catch (error) {
      // A typo in an attribute must not take the UI down with it: report it once,
      // keep showing the last valid loader, and mark the element for inspection.
      const message = error instanceof Error ? error.message : String(error);
      console.error(`wavelo-loader: ${message}`);
      this.setAttribute('data-wavelo-error', message);
      if (this.lastGood) this.innerHTML = this.lastGood;
    }
  }
}

export function defineWaveloElements(): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get('wavelo-loader')) customElements.define('wavelo-loader', WaveloLoaderElement);
}

/** `WaveloElement` is the alias for `WaveloLoaderElement`. */
export const WaveloElement = WaveloLoaderElement;
export type WaveloElement = WaveloLoaderElement;

declare global {
  interface HTMLElementTagNameMap {
    'wavelo-loader': WaveloLoaderElement;
  }
}
