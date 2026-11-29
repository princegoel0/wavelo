import { loaderRegistry, renderLoader } from '@wavelo/core';
import { allStyles } from '@wavelo/core/css';

export interface ExportBundleOptions {
  layer?: boolean;
  layerName?: string;
}

export interface ExportBundleResult {
  designs: readonly string[];
  slicesUsed: readonly string[];
  css: string;
  snippets: Readonly<Record<string, string>>;
  bytes: {
    selectedCssBytes: number;
    fullCatalogCssBytes: number;
    savedBytes: number;
  };
}

/**
 * Build-time loader export tool (F30).
 * Validates selected IDs, deduplicates stylesheet slices, emits optional `@layer` CSS,
 * and reports actual byte savings against the full catalog stylesheet.
 */
export function exportLoaderBundle(
  allowlist: readonly string[],
  options: ExportBundleOptions = {}
): ExportBundleResult {
  if (!Array.isArray(allowlist) || allowlist.length === 0) {
    throw new Error('Allowlist must include at least one design ID.');
  }
  const byId = new Map(loaderRegistry.map((d) => [d.id, d]));
  const uniqueIds = [...new Set(allowlist)];
  const slices = new Map<string, string>();
  const snippets: Record<string, string> = {};

  for (const id of uniqueIds) {
    const def = byId.get(id);
    if (!def) throw new Error(`Unknown design ID "${id}" in export allowlist.`);
    const result = renderLoader({ type: id });
    if (!slices.has(result.styleKey)) {
      slices.set(result.styleKey, result.css);
    }
    const camel = id.replace(/-([a-z])/g, (_: string, c: string) => c.toUpperCase());
    snippets[id] = `import { ${camel} } from '@wavelo/core/loaders/${id}';`;
  }

  let css = [...slices.values()].join('\n');
  if (options.layer) {
    const layerName = options.layerName ?? 'wavelo';
    if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(layerName)) throw new Error(`Unsafe @layer name: ${layerName}`);
    css = `@layer ${layerName} {\n${css}\n}`;
  }

  const encoder = new TextEncoder();
  const selectedCssBytes = encoder.encode(css).byteLength;
  const fullCatalogCssBytes = encoder.encode(allStyles).byteLength;

  return {
    designs: uniqueIds,
    slicesUsed: [...slices.keys()],
    css,
    snippets,
    bytes: {
      selectedCssBytes,
      fullCatalogCssBytes,
      savedBytes: Math.max(0, fullCatalogCssBytes - selectedCssBytes)
    }
  };
}

export interface StaticCspConfigEntry {
  className: string;
  type: string;
  size?: string;
  color?: string;
}

const SAFE_CLASS = /^[a-zA-Z][a-zA-Z0-9_-]*$/;
const SAFE_LENGTH = /^(?:\d+(?:\.\d+)?(?:px|rem|em|%)|0)$/;
const SAFE_COLOR = /^(?:#[0-9a-f]{3}(?:[0-9a-f]{3})?|rgba?\(\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*,\s*\d{1,3}%?(?:\s*,\s*(?:\d{1,3}%?|\d*\.\d+)\s*)?\)|hsla?\(\s*\d{1,3}(?:deg)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(?:\s*,\s*(?:\d{1,3}%?|\d*\.\d+)\s*)?\)|currentColor|transparent)$/i;

/**
 * Strict-CSP static export mode (F41).
 * Emits external CSS classes for a bounded config allowlist so consumers running
 * `style-src-attr 'none'` need zero inline `style="..."` attributes.
 */
export function exportStaticStrictCsp(entries: readonly StaticCspConfigEntry[]) {
  const base = exportLoaderBundle(entries.map((e) => e.type));
  const rules: string[] = [];
  const diagnostics: string[] = [];

  for (const entry of entries) {
    if (!SAFE_CLASS.test(entry.className)) {
      diagnostics.push(`Invalid className "${entry.className}" skipped.`);
      continue;
    }
    const decls: string[] = [];
    if (entry.size !== undefined) {
      if (!SAFE_LENGTH.test(entry.size)) diagnostics.push(`Invalid size "${entry.size}" skipped for .${entry.className}.`);
      else decls.push(`--wavelo-size:${entry.size}`);
    }
    if (entry.color !== undefined) {
      if (!SAFE_COLOR.test(entry.color)) diagnostics.push(`Invalid color "${entry.color}" skipped for .${entry.className}.`);
      else decls.push(`--wavelo-color:${entry.color}`);
    }
    if (decls.length > 0) rules.push(`.${entry.className}{${decls.join(';')}}`);
  }

  const css = `${base.css}\n${rules.join('\n')}`.trim();
  return {
    css,
    classCount: rules.length,
    cssBytes: new TextEncoder().encode(css).byteLength,
    diagnostics
  };
}
