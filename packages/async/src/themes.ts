import type { LoaderConfig } from '@wavelo/core';

export interface ThemePack {
  version: 1;
  name: string;
  tokens: Readonly<Record<string, string>>;
  defaults?: Readonly<Partial<LoaderConfig>>;
  overrides?: Readonly<Record<string, Readonly<Partial<LoaderConfig>>>>;
}

const VALID_TOKEN_RE = /^--wavelo-[a-z-]+$/;

/**
 * Validated, serializable design-system theme pack (F20).
 * Cannot rewrite frozen built-in presets; applies scoped tokens and defaults cleanly.
 */
export function createThemePack(pack: ThemePack) {
  if (pack.version !== 1) throw new Error(`Unsupported theme pack version: ${pack.version}`);
  if (!pack.name.trim()) throw new Error('Theme pack name is required.');
  for (const [token, value] of Object.entries(pack.tokens)) {
    if (!VALID_TOKEN_RE.test(token)) {
      throw new Error(`Invalid theme pack token "${token}". Only --wavelo-* tokens are permitted.`);
    }
    if (/[;{}<>]/.test(value)) {
      throw new Error(`Unsafe characters in theme pack token "${token}".`);
    }
  }

  return {
    pack,
    toCss(selector = ':root'): string {
      const decls = Object.entries(pack.tokens)
        .map(([k, v]) => `${k}:${v}`)
        .join(';');
      return `${selector}{${decls}}`;
    },
    applyTo(element: HTMLElement): () => void {
      const previous = new Map<string, string>();
      for (const [k, v] of Object.entries(pack.tokens)) {
        previous.set(k, element.style.getPropertyValue(k));
        element.style.setProperty(k, v);
      }
      return () => {
        for (const [k, prev] of previous.entries()) {
          if (prev) element.style.setProperty(k, prev);
          else element.style.removeProperty(k);
        }
      };
    },
    resolveConfig(type: string, instanceConfig: LoaderConfig = {}): LoaderConfig {
      return {
        ...pack.defaults,
        ...pack.overrides?.[type],
        ...instanceConfig,
        type: instanceConfig.type ?? type
      };
    }
  };
}

export interface LowMotionPose {
  designId: string;
  pose: 'isometric-rest' | 'static-arc' | 'paused-frame' | 'subtle-opacity';
  transform?: string;
  opacity?: number;
}

const LOW_MOTION_POSES: Readonly<Record<string, LowMotionPose>> = {
  cube: { designId: 'cube', pose: 'isometric-rest', transform: 'rotateX(-24deg) rotateY(32deg)' },
  tesseract: { designId: 'tesseract', pose: 'isometric-rest', transform: 'rotateX(-20deg) rotateY(35deg)' },
  'solar-system': { designId: 'solar-system', pose: 'isometric-rest', transform: 'rotateX(65deg)' },
  ring: { designId: 'ring', pose: 'static-arc', transform: 'rotate(45deg)' },
  'dna-double-helix': { designId: 'dna-double-helix', pose: 'paused-frame', opacity: 0.9 },
  'quantum-superposition': { designId: 'quantum-superposition', pose: 'isometric-rest', transform: 'rotateY(25deg)' }
};

/**
 * Authored low-motion treatment metadata (F29).
 * Preserves visual identity without adding motion under `reducedMotion: 'always'`.
 */
export function getLowMotionPose(designId: string): LowMotionPose {
  return LOW_MOTION_POSES[designId] ?? { designId, pose: 'subtle-opacity', opacity: 0.85 };
}
