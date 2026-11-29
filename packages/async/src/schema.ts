import { loaderConfigKeys, loaderIds, loaderRegistry } from '@wavelo/core';

/**
 * Generated JSON Schema (2020-12) for serializable LoaderConfig (F23).
 */
export function generateConfigSchema() {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'WaveloLoaderConfig',
    type: 'object',
    additionalProperties: false,
    properties: {
      type: { type: 'string', enum: [...loaderIds] },
      size: { type: ['number', 'string'] },
      width: { type: ['number', 'string'] },
      height: { type: ['number', 'string'] },
      color: { type: 'string' },
      secondaryColor: { type: 'string' },
      backgroundColor: { type: 'string' },
      speed: { type: 'number', minimum: 0.1, maximum: 10 },
      duration: { type: ['number', 'string'] },
      strokeWidth: { type: 'number', minimum: 0.5, maximum: 32 },
      theme: { type: 'string', enum: ['light', 'dark', 'system'] },
      direction: { type: 'string', enum: ['normal', 'reverse'] },
      paused: { type: 'boolean' },
      label: { type: 'string' },
      className: { type: 'string' },
      reducedMotion: { type: 'string', enum: ['auto', 'always', 'never'] },
      value: { type: 'number', minimum: 0 },
      max: { type: 'number', exclusiveMinimum: 0 },
      valueText: { type: 'string' },
      decorative: { type: 'boolean' },
      loading: { type: 'boolean' },
      count: { type: 'integer', minimum: 1 },
      inline: { type: 'boolean' }
    },
    'x-wavelo-config-keys': [...loaderConfigKeys]
  };
}

/**
 * Generated capability manifest for all catalog designs (F23).
 */
export function generateCapabilityManifest() {
  return {
    version: 1,
    count: loaderRegistry.length,
    designs: loaderRegistry.map((entry) => ({
      id: entry.id,
      name: entry.name,
      category: entry.category,
      kind: entry.kind,
      dimension: entry.dimension,
      supportsProgress: entry.supportsProgress,
      options: [...entry.options]
    }))
  };
}
