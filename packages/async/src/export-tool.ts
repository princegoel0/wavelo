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
