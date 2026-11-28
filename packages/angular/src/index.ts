import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  InjectionToken,
  inject,
  OnChanges,
  OnDestroy,
  OnInit,
  Renderer2,
  SimpleChanges
} from '@angular/core';
import { ensureStyles, mergeWaveloConfig, renderLoader } from '@wavelo/core';
import type { LoaderConfig, RenderResult, WaveloDefaults } from '@wavelo/core';

export type WaveloInputs = LoaderConfig;

/**
 * Options every `wavelo-loader` in this injector's tree inherits:
 * `providers: [{ provide: WAVELO_DEFAULTS, useValue: { color: '#6366f1', speed: 0.5 } }]`.
 * An input on the component itself always wins.
 */
export const WAVELO_DEFAULTS = new InjectionToken<WaveloDefaults>('WAVELO_DEFAULTS');

/**
 * Renders a design into the host element. `style` is bound as `waveloStyle`
 * because Angular reserves `[style]` for its own style bindings.
 *
 * Styles land in `document.head` once per slice; for server rendering include
 * `@wavelo/core/styles.css` in the head.
 */
@Component({
  selector: 'wavelo-loader',
  standalone: true,
  template: '',
  styles: [':host{display:contents}'],
  inputs: [
    'brand',
    'type', 'size', 'width', 'height', 'color', 'secondaryColor', 'backgroundColor',
    'speed', 'duration', 'strokeWidth', 'theme', 'direction', 'paused', 'label',
    'className', 'waveloStyle: style', 'reducedMotion', 'data-testid', 'value', 'max',
    'labelledBy', 'describedBy', 'valueText', 'decorative', 'loading', 'count', 'inline'
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoaderComponent implements OnInit, OnChanges, OnDestroy {
  brand?: LoaderConfig['brand'];
  type?: string;
  size?: number | string;
  width?: number | string;
  height?: number | string;
  color?: string;
  secondaryColor?: string;
  backgroundColor?: string;
  speed?: number;
  duration?: number | string;
  strokeWidth?: number;
  theme?: LoaderConfig['theme'];
  direction?: LoaderConfig['direction'];
  paused?: LoaderConfig['paused'];
  label?: string;
  className?: string;
  style?: LoaderConfig['style'];
  reducedMotion?: LoaderConfig['reducedMotion'];
  'data-testid'?: string;
  value?: number;
  max?: number;
  labelledBy?: string;
  describedBy?: string;
  valueText?: string;
  decorative?: boolean;
  loading?: boolean;
  count?: number;
  inline?: boolean;

  private readonly element = inject(ElementRef<HTMLElement>);
  private readonly renderer = inject(Renderer2);
  private readonly defaults = inject(WAVELO_DEFAULTS, { optional: true });
  private observer: MutationObserver | null = null;
  private initialized = false;

  ngOnInit(): void {
    if (!this.initialized) this.render();
    if (typeof MutationObserver !== 'undefined' && !this.observer) {
      this.observer = new MutationObserver((records) => {
        if (records.some((record) => record.attributeName?.startsWith('data-'))) this.render();
      });
      this.observer.observe(this.element.nativeElement, { attributes: true });
    }
  }

  ngOnChanges(_changes: SimpleChanges): void {
    this.render();
  }

  private render(): void {
    this.initialized = true;
    const config: LoaderConfig = {
      brand: this.brand,
      type: this.type,
      size: this.size,
      width: this.width,
      height: this.height,
      color: this.color,
      secondaryColor: this.secondaryColor,
      backgroundColor: this.backgroundColor,
      speed: this.speed,
      duration: this.duration,
      strokeWidth: this.strokeWidth,
      theme: this.theme,
      direction: this.direction,
      paused: this.paused,
      label: this.label,
      className: this.className,
      style: this.style,
      reducedMotion: this.reducedMotion,
      'data-testid': this['data-testid'],
      value: this.value,
      max: this.max,
      labelledBy: this.labelledBy,
      describedBy: this.describedBy,
      valueText: this.valueText,
      decorative: this.decorative,
      loading: this.loading,
      count: this.count,
      inline: this.inline
    };
    const result = renderLoader(mergeWaveloConfig(this.defaults, this.withHostDataAttributes(config)));
    ensureStyles(result.css);
    this.renderer.setProperty(this.element.nativeElement, 'innerHTML', result.html);
  }

  /** `data-*` attributes on the host element are part of the configuration. */
  private withHostDataAttributes(config: LoaderConfig): LoaderConfig {
    const host = this.element.nativeElement as HTMLElement;
    const merged: Record<string, unknown> = { ...config };
    for (const attribute of host.attributes) {
      if (attribute.name.startsWith('data-')) merged[attribute.name] = attribute.value;
    }
    return merged as LoaderConfig;
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.renderer.setProperty(this.element.nativeElement, 'innerHTML', '');
  }
}

/** The render result without Angular, for server rendering and tests. */
export function renderAngularLoader(inputs: WaveloInputs = {}, defaults?: WaveloDefaults): RenderResult {
  return renderLoader(mergeWaveloConfig(defaults, inputs));
}
