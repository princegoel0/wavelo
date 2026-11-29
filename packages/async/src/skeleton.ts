export type SkeletonPrimitiveKind = 'block' | 'text' | 'avatar' | 'row' | 'stack' | 'grid';

export interface SkeletonNode {
  kind: SkeletonPrimitiveKind;
  width?: string;
  height?: string;
  lines?: number;
  columns?: number;
  gap?: string;
  radius?: string;
  aspectRatio?: string;
  children?: readonly SkeletonNode[];
}

export interface GeometryReservationOptions {
  aspectRatio?: string;
  minBlockSize?: string;
  lines?: number;
  lineHeight?: number;
}

const MAX_DEPTH = 6;
const MAX_NODES = 100;
const SAFE_LEN_RE = /^[0-9]+(?:\.[0-9]+)?(?:px|rem|em|%|cqi|vw|vh)?$/i;

function escAttr(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function safeLen(val: string | undefined): string | undefined {
  if (!val) return undefined;
  return SAFE_LEN_RE.test(val.trim()) ? val.trim() : undefined;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Validates and renders a serializable skeleton composition tree (F11 + F13).
 * Bounds nesting/node counts, rejects arbitrary HTML/callbacks, and uses deterministic
 * seeded line widths so SSR and client hydration always match.
 */
export function renderSkeletonTree(
  root: SkeletonNode,
  options: { seed?: number; idPrefix?: string; label?: string } = {}
): { html: string; nodeCount: number } {
  const rand = mulberry32(options.seed ?? 1337);
  const idPrefix = options.idPrefix ?? 'wavelo-sk';
  let nodeCount = 0;

  const renderNode = (node: SkeletonNode, depth: number): string => {
    if (depth > MAX_DEPTH) throw new RangeError(`Skeleton tree exceeds max depth of ${MAX_DEPTH}.`);
    nodeCount += 1;
    if (nodeCount > MAX_NODES) throw new RangeError(`Skeleton tree exceeds max node count of ${MAX_NODES}.`);

    const id = `${idPrefix}-${nodeCount}`;
    const styleParts: string[] = [];
    const w = safeLen(node.width);
    const h = safeLen(node.height);
    const gap = safeLen(node.gap);
    const radius = safeLen(node.radius);
    if (w) styleParts.push(`width:${w}`);
    if (h) styleParts.push(`height:${h}`);
    if (gap) styleParts.push(`gap:${gap}`);
    if (radius) styleParts.push(`border-radius:${radius}`);
    if (node.aspectRatio && /^\d+\s*\/\s*\d+$/.test(node.aspectRatio.trim())) {
      styleParts.push(`aspect-ratio:${node.aspectRatio.trim()}`);
    }

    if (node.kind === 'text') {
      const lines = Math.max(1, Math.min(20, node.lines ?? 3));
      const items = Array.from({ length: lines }, (_, i) => {
        const pct = i === lines - 1 ? Math.round(45 + rand() * 35) : Math.round(78 + rand() * 22);
        return `<span class="wavelo__part wavelo-sk__line" style="width:${pct}%" aria-hidden="true"></span>`;
      }).join('');
      return `<div id="${escAttr(id)}" class="wavelo-sk wavelo-sk--text" style="${escAttr(styleParts.join(';'))}">${items}</div>`;
    }

    if (node.kind === 'avatar' || node.kind === 'block') {
      const cls = node.kind === 'avatar' ? 'wavelo-sk wavelo-sk--avatar' : 'wavelo-sk wavelo-sk--block';
      return `<div id="${escAttr(id)}" class="${cls}" style="${escAttr(styleParts.join(';'))}" aria-hidden="true"></div>`;
    }

    if (node.kind === 'grid') {
      const cols = Math.max(1, Math.min(12, node.columns ?? 2));
      styleParts.push(`display:grid`, `grid-template-columns:repeat(${cols},minmax(0,1fr))`);
    } else if (node.kind === 'row') {
      styleParts.push(`display:flex`, `flex-direction:row`, `align-items:center`);
    } else {
      styleParts.push(`display:flex`, `flex-direction:column`);
    }

    const inner = (node.children ?? []).map((child) => renderNode(child, depth + 1)).join('');
    return `<div id="${escAttr(id)}" class="wavelo-sk wavelo-sk--${node.kind}" style="${escAttr(styleParts.join(';'))}">${inner}</div>`;
  };

  const body = renderNode(root, 1);
  const aria = options.label ? ` role="status" aria-label="${escAttr(options.label)}"` : ` aria-hidden="true"`;
  return {
    html: `<div class="wavelo wavelo--skeleton wavelo-sk-root"${aria}>${body}</div>`,
    nodeCount
  };
}

/**
 * Content geometry reservation helper (F12).
 * Computes deterministic CSS reservation declarations without hidden DOM cloning.
 */
export function reserveGeometry(options: GeometryReservationOptions = {}): Record<string, string> {
  const styles: Record<string, string> = {};
  if (options.aspectRatio && /^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/.test(options.aspectRatio.trim())) {
    styles.aspectRatio = options.aspectRatio.trim();
  }
  const minBlock = safeLen(options.minBlockSize);
  if (minBlock) {
    styles.minBlockSize = minBlock;
  } else if (options.lines && options.lines > 0) {
    const lh = options.lineHeight && options.lineHeight > 0 ? options.lineHeight : 1.5;
    styles.minBlockSize = `${Math.round(options.lines * lh * 100) / 100}em`;
  }
  return styles;
}

export interface SchemaDescriptor {
  kind: 'table' | 'form' | 'card';
  columns?: number;
  rows?: number;
  fields?: readonly { type: string }[];
  hasMedia?: boolean;
  lines?: number;
}

/**
 * Deterministic schema-to-skeleton generator (F28).
 */
export function skeletonFromSchema(descriptor: SchemaDescriptor): {
  tree: SkeletonNode;
  diagnostics: readonly string[];
} {
  const diagnostics: string[] = [];
  if (descriptor.kind === 'table') {
    const cols = Math.max(1, Math.min(8, descriptor.columns ?? 4));
    const rows = Math.max(1, Math.min(10, descriptor.rows ?? 4));
    return {
      tree: {
        kind: 'stack',
        gap: '0.5rem',
        children: Array.from({ length: rows }, () => ({
          kind: 'grid',
          columns: cols,
          gap: '0.5rem',
          children: Array.from({ length: cols }, () => ({ kind: 'block', height: '1rem' }))
        }))
      },
      diagnostics
    };
  }
  if (descriptor.kind === 'form') {
    const fields = descriptor.fields ?? [{ type: 'text' }, { type: 'text' }];
    const children: SkeletonNode[] = fields.map((f) => {
      if (f.type === 'textarea') return { kind: 'block', height: '4.5rem' };
      if (f.type === 'checkbox' || f.type === 'toggle') return { kind: 'block', width: '1.5rem', height: '1.5rem' };
      if (f.type !== 'text' && f.type !== 'select' && f.type !== 'number') {
        diagnostics.push(`Unsupported form field type "${f.type}"; defaulted to text input placeholder.`);
      }
      return { kind: 'block', height: '2.25rem' };
    });
    return { tree: { kind: 'stack', gap: '0.75rem', children }, diagnostics };
  }
  return {
    tree: {
      kind: 'stack',
      gap: '0.75rem',
      children: [
        ...(descriptor.hasMedia ? [{ kind: 'block' as const, height: '8rem', aspectRatio: '16 / 9' }] : []),
        { kind: 'text', lines: descriptor.lines ?? 3 }
      ]
    },
    diagnostics
  };
}
