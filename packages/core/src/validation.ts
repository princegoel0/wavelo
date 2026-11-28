import { LoaderConfigurationError, LoaderConfig, NormalizedLoaderConfig, Theme } from './types.js';
import { normalizeBrand } from './brand.js';
import { behavioralDataAttributes, loaderConfigKeys } from './config.js';

/**
 * Anything that could end a declaration, open a block, load a URL or break out of
 * an attribute. Rejecting these is what makes a permissive grammar safe: an
 * unrecognised CSS value is ignored by the browser instead of reaching the sheet.
 */
const UNSAFE_CSS = /[;"'<>{}\\]|url\s*\(/i;
/** Hex, a keyword, or a colour function — nested arguments included. */
const SAFE_COLOR = /^(?:#[0-9a-f]{3,8}|[a-z][a-z0-9-]*(?:\(.+\))?)$/i;
/** `auto`, a number with a unit of at most five letters, or a function call. */
const SAFE_DIMENSION = /^(?:auto|-?\d+(?:\.\d+)?[a-z%]{1,5}|(?:calc|min|max|clamp|env)\(.+\)|var\(--wavelo-[a-z0-9-]+\))$/i;

function guarded(value: string, limit: number, pattern: RegExp, label: string, hint: string): string {
  const text = String(value).trim();
  if (!pattern.test(text) || text.length > limit || UNSAFE_CSS.test(text)) {
    throw new LoaderConfigurationError(`Invalid ${label}: ${value}. ${hint}`);
  }
  return text;
}

const COLOR_HINT = 'Use hex, a colour keyword, or a function like rgb(), oklch(), color-mix().';
const DIMENSION_HINT = 'Use a number with a unit, auto, or calc()/min()/max()/clamp()/env()/var().';
const CLASS_HINT =
  'Use class names separated by spaces; arbitrary selector variants like [&>*] belong on a wrapper element.';

// The characters a real class attribute value contains. The previous whitelist was
// [A-Za-z0-9 _-], which rejected the way almost every consumer styles a loader: Tailwind
// variants use `:` (`dark:text-indigo-400`, `md:size-6`, `group-hover:opacity-50`), arbitrary
// values use brackets, parentheses, `#`, `%`, `,`, `/` and `=` (`[--wavelo-size:24px]`,
// `bg-red-500/50`, `data-[state=open]:opacity-50`), important uses `!`, and container queries
// use `@`. Every one of those threw a LoaderConfigurationError.
//
// Still refused: `< > " ' & \ ; { } | + ~ $ ^ backtick`, whitespace below a space, and anything
// else outside the set — which covers the characters that could end an attribute or start a
// tag. Arbitrary *selector* variants (`[&>*]:mt-2`) need `&` and `>` and are therefore refused:
// put those rules on a wrapper element instead. escapeHtml escapes the value when it reaches the
// markup, so this is defence in depth rather than the only barrier.
const SAFE_CLASS = /^[A-Za-z0-9 _:.@!#%\/,()[\]*=-]{0,256}$/;
const SAFE_DATA_NAME = /^data-[a-z][a-z0-9._-]{0,60}$/;
const SAFE_ID_REFERENCE = /^[A-Za-z_][A-Za-z0-9_:.-]{0,63}(?:\s+[A-Za-z_][A-Za-z0-9_:.-]{0,63}){0,7}$/;
const THEMES: Theme[] = ['light', 'dark', 'system'];

/** Space-separated `id` references, as `aria-labelledby` and `aria-describedby` take them. */
function identifierList(value: string | undefined, label: string): string | undefined {
  if (value === undefined) return undefined;
  const text = String(value).trim();
  if (!SAFE_ID_REFERENCE.test(text)) throw new LoaderConfigurationError(`Invalid ${label}: ${value}. Give one or more element ids separated by spaces.`);
  return text;
}

function textValue(value: string | undefined, label: string, limit: number): string | undefined {
  if (value === undefined) return undefined;
  const text = String(value).trim();
  // An empty string means "no text here", not an error: templates pass `label=""`
  // when a caption is absent.
  if (!text) return undefined;
  if (text.length > limit || /[\u0000-\u001f]/.test(text)) {
    throw new LoaderConfigurationError(`${label} must be at most ${limit} characters with no control characters.`);
  }
  return text;
}

/**
 * `aria-*` and `role` are written by the renderer from the accessibility options, so
 * passing them directly would be silently ignored — which is the failure mode this
 * library removes rather than repeats.
 */
const OWN_ACCESSIBILITY_KEYS = new Set(['label', 'labelledBy', 'describedBy', 'valueText', 'decorative']);
const PUBLIC_CONFIG_KEYS = new Set(loaderConfigKeys);
const PUBLIC_DATA_ATTRIBUTES = new Set<string>(behavioralDataAttributes);

function rejectForeignAccessibility(input: LoaderConfig): void {
  for (const key of Object.keys(input)) {
    if (OWN_ACCESSIBILITY_KEYS.has(key)) continue;
    if (/^aria-/i.test(key) || key.toLowerCase() === 'role') {
      throw new LoaderConfigurationError(
        `${key} is not a Wavelo option. Use label, labelledBy, describedBy, valueText or decorative; the renderer owns role and aria-*.`
      );
    }
  }
}

function rejectUnknownOptions(input: LoaderConfig): void {
  for (const key of Object.keys(input)) {
    if (PUBLIC_CONFIG_KEYS.has(key) || key.startsWith('data-')) continue;
    throw new LoaderConfigurationError(`${key} is not a Wavelo option. See the configuration reference for supported keys.`);
  }
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character] as string);
}

function dimension(value: number | string | undefined, fallback: string): string {
  if (value === undefined) return fallback;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0 || value > 2000) throw new LoaderConfigurationError('Dimensions must be finite values between 0 and 2000.');
    return `${value}px`;
  }
  return guarded(value, 80, SAFE_DIMENSION, 'dimension', DIMENSION_HINT);
}

/**
 * Colours are validated but never defaulted here. Emitting a default like
 * `--wavelo-color: var(--wavelo-color, #6366f1)` on the element that also
 * declares the property is a self-reference, which CSS resolves as invalid at
 * computed-value time — the colour and every gradient using it would be lost.
 * Defaults live in the stylesheet rules that consume each property instead.
 */
function optionalColor(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  return guarded(value, 120, SAFE_COLOR, 'color', COLOR_HINT);
}

/**
 * `style` carries any CSS declaration, so size, radius or easing can be overridden
 * from the config object without leaving it — the escape hatch a raw `style` prop
 * gives a React component. A key that is not a property name, or a value that could
 * end a declaration or open a block, is rejected rather than dropped: a silently
 * discarded option is exactly the failure this library exists to remove.
 */
const CSS_PROPERTY = /^(?:--[a-z0-9_-]+|[a-z][a-z0-9-]*)$/i;

function safeStyle(style: LoaderConfig['style']): Record<string, string> {
  if (style === undefined) return {};
  if (typeof style !== 'object' || Array.isArray(style)) throw new LoaderConfigurationError('style must be an object of CSS properties.');
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(style)) {
    // camelCase arrives from JSX and template bindings; CSS wants kebab-case.
    const property = key.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    if (!CSS_PROPERTY.test(property)) throw new LoaderConfigurationError(`Unsupported style key: ${key}`);
    const stringValue = String(value);
    if (/[\u0000-\u001f<>"'`{};\\@]|url\s*\(/i.test(stringValue)) throw new LoaderConfigurationError(`Invalid CSS value for ${key}`);
    result[property] = stringValue;
  }
  return result;
}

/** `data-*` config keys are emitted as attributes; anything else is rejected. */
function safeDataAttributes(input: LoaderConfig): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!key.startsWith('data-') || value === undefined) continue;
    if (!SAFE_DATA_NAME.test(key)) throw new LoaderConfigurationError(`Invalid data attribute name: ${key}`);
    if (key.startsWith('data-wavelo-') && !PUBLIC_DATA_ATTRIBUTES.has(key)) {
      throw new LoaderConfigurationError(`${key} is reserved by Wavelo. Use data-wavelo-state or data-wavelo-constellation for built-in behavior.`);
    }
    const stringValue = String(value);
    if (/[\u0000-\u001f]/.test(stringValue)) throw new LoaderConfigurationError(`Invalid data attribute value for ${key}`);
    result[key] = stringValue;
  }
  return result;
}

function duration(value: number | string | undefined, speed: number): string {
  if (value === undefined) return `${1 / speed}s`;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0 || value > 60) throw new LoaderConfigurationError('duration must be between 0 and 60 seconds.');
    return `${value}s`;
  }
  const text = String(value).trim();
  if (!/^\d+(?:\.\d+)?(?:ms|s)$/.test(text)) throw new LoaderConfigurationError('duration must use seconds or milliseconds.');
  return text;
}

/**
 * `paused` is one rule for every path. Framework templates deliver attributes as
 * strings, so `paused=""` means true and `paused="false"`/`"0"`/`false` mean
 * false, and a JavaScript caller passing the same strings gets the same result
 * as the custom element.
 */
function optionalBoolean(value: unknown): boolean | undefined {
  if (value === undefined) return undefined;
  return value !== false && value !== 'false' && value !== '0';
}

function number(value: number | undefined, bounds: [number, number], label: string, exclusiveMin = false): number | undefined {
  if (value === undefined) return undefined;
  const parsed = typeof value === 'string' ? Number(value) : value;
  const lower = exclusiveMin ? parsed > bounds[0] : parsed >= bounds[0];
  if (!Number.isFinite(parsed) || !lower || parsed > bounds[1]) {
    throw new LoaderConfigurationError(`${label} must be ${exclusiveMin ? 'greater than' : 'at least'} ${bounds[0]} and at most ${bounds[1]}.`);
  }
  return parsed;
}

/** A count of repeated tracks; fractional track counts are a mistake, not a shape. */
function trackCount(value: number | undefined): number | undefined {
  const count = number(value, [1, 12], 'count');
  if (count !== undefined && !Number.isInteger(count)) throw new LoaderConfigurationError('count must be a whole number of tracks.');
  return count;
}

export function normalizeConfig(input: LoaderConfig): NormalizedLoaderConfig {
  rejectForeignAccessibility(input);
  rejectUnknownOptions(input);
  guarded(input.className ?? '', 256, SAFE_CLASS, 'className', CLASS_HINT);
  const speed = number(input.speed, [0, 20], 'speed', true) ?? 1;
  const max = number(input.max, [0, Number.MAX_SAFE_INTEGER], 'max', true) ?? 100;
  const value = number(input.value, [0, max], 'value');
  const strokeWidth = number(input.strokeWidth, [0, 100], 'strokeWidth', true) ?? 3;
  const count = trackCount(input.count);
  if (input.direction !== undefined && !['normal', 'reverse'].includes(input.direction)) throw new LoaderConfigurationError('direction must be normal or reverse.');
  if (input.reducedMotion !== undefined && !['auto', 'always', 'never'].includes(input.reducedMotion)) throw new LoaderConfigurationError('reducedMotion must be auto, always, or never.');
  if (input.theme !== undefined && !THEMES.includes(input.theme)) throw new LoaderConfigurationError('theme must be light, dark, or system.');
  return {
    ...input,
    brand: normalizeBrand(input.brand),
    size: dimension(input.size, '2.5rem'),
    width: dimension(input.width, dimension(input.size, '2.5rem')),
    height: dimension(input.height, dimension(input.size, '2.5rem')),
    color: optionalColor(input.color),
    secondaryColor: optionalColor(input.secondaryColor),
    backgroundColor: optionalColor(input.backgroundColor),
    duration: duration(input.duration, speed),
    speed,
    strokeWidth,
    theme: input.theme ?? 'light',
    paused: optionalBoolean(input.paused),
    decorative: optionalBoolean(input.decorative),
    loading: optionalBoolean(input.loading) ?? true,
    inline: optionalBoolean(input.inline),
    count,
    label: textValue(input.label, 'label', 200),
    labelledBy: identifierList(input.labelledBy, 'labelledBy'),
    describedBy: identifierList(input.describedBy, 'describedBy'),
    // An explicit empty valueText suppresses a design's generated label.
    valueText: input.valueText === undefined ? undefined : textValue(input.valueText, 'valueText', 200) ?? '',
    max,
    value,
    style: safeStyle(input.style),
    dataAttributes: safeDataAttributes(input)
  } as NormalizedLoaderConfig;
}
