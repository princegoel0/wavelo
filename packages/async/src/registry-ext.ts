import { loaderIds } from '@wavelo/core';
import type { LoaderConfig } from '@wavelo/core';

export interface CustomDesignDefinition {
  id: string;
  name: string;
  category: string;
  description: string;
  css: string;
  render: (config: LoaderConfig) => string;
}

const BUILTIN_SET = new Set<string>(loaderIds);
const NAMESPACED_ID_RE = /^[a-z][a-z0-9-]*\/[a-z][a-z0-9-]*$/;

/**
 * Separate typed custom-design registry (F22).
 * Enforces namespaced IDs (`org/name`), prevents built-in collisions, and requires
 * trusted developer-authored render functions rather than remote HTML strings.
 */
export function createCustomDesignRegistry() {
  const designs = new Map<string, CustomDesignDefinition>();

  return {
    register(definition: CustomDesignDefinition) {
      if (!NAMESPACED_ID_RE.test(definition.id)) {
        throw new Error(`Custom design ID "${definition.id}" must be namespaced (e.g. "acme/pulse").`);
      }
      if (BUILTIN_SET.has(definition.id) || designs.has(definition.id)) {
        throw new Error(`Custom design ID "${definition.id}" collides with an existing design.`);
      }
      if (typeof definition.render !== 'function') {
        throw new Error(`Custom design "${definition.id}" must provide a render function.`);
      }
      designs.set(definition.id, definition);
    },
    get(id: string) {
      return designs.get(id);
    },
    list() {
      return [...designs.values()];
    },
    render(id: string, config: LoaderConfig = {}) {
      const def = designs.get(id);
      if (!def) throw new Error(`Unknown custom design "${id}".`);
      return {
        html: def.render(config),
        css: def.css,
        definition: def
      };
    }
  };
}
