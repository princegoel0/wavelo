export type StageStatus = 'pending' | 'active' | 'completed' | 'skipped' | 'failed';

export interface StageDefinition {
  id: string;
  label: string;
  weight?: number;
  total?: number;
}

export interface StageState {
  id: string;
  label: string;
  weight: number;
  status: StageStatus;
  completed: number;
  total: number | undefined;
  error: unknown;
}

export interface StageProgressSnapshot {
  stages: readonly StageState[];
  currentStage: StageState | undefined;
  assistiveLabel: string;
  busy: boolean;
  indeterminate: boolean;
  percent: number | undefined;
  hasFailure: boolean;
}

export interface StageProgressModel {
  getSnapshot: () => StageProgressSnapshot;
  subscribe: (listener: (snapshot: StageProgressSnapshot) => void) => () => void;
  start: (id: string) => void;
  update: (id: string, completed: number, total?: number) => void;
  complete: (id: string) => void;
  skip: (id: string) => void;
  fail: (id: string, error?: unknown) => void;
  reset: () => void;
}

function computeStageSnapshot(stages: StageState[]): StageProgressSnapshot {
  let busy = false;
  let hasFailure = false;
  let hasUnknown = false;
  let weightSum = 0;
  let weightedFraction = 0;

  for (const s of stages) {
    if (s.status === 'active') busy = true;
    if (s.status === 'failed') hasFailure = true;
    if (s.status === 'skipped') continue;
    weightSum += s.weight;
    if (s.status === 'completed') {
      weightedFraction += s.weight;
    } else if (s.total !== undefined && s.total > 0) {
      weightedFraction += s.weight * Math.max(0, Math.min(1, s.completed / s.total));
    } else if (s.status === 'active' || s.status === 'pending') {
      hasUnknown = true;
    }
  }

  const currentStage =
    stages.find((s) => s.status === 'active') ??
    stages.find((s) => s.status === 'failed') ??
    stages.find((s) => s.status === 'pending');

  const indeterminate = weightSum === 0 || hasUnknown;
  const percent = indeterminate ? undefined : Math.round((weightedFraction / weightSum) * 100);
  const assistiveLabel = currentStage
    ? `${currentStage.label}: ${currentStage.status}${percent !== undefined ? ` (${percent}%)` : ''}`
    : 'All stages completed';

  return {
    stages: stages.map((s) => ({ ...s })),
    currentStage: currentStage ? { ...currentStage } : undefined,
    assistiveLabel,
    busy,
    indeterminate,
    percent,
    hasFailure
  };
}

/**
 * Stage-aware progress model (F14).
 * Tracks named sequential stages with explicit weights and honest indeterminate states.
 */
export function createStageProgress(definitions: readonly StageDefinition[]): StageProgressModel {
  if (!Array.isArray(definitions) || definitions.length === 0) {
    throw new RangeError('StageProgress requires at least one stage definition.');
  }
  const seen = new Set<string>();
  const initial: StageState[] = definitions.map((d) => {
    if (seen.has(d.id)) {
      throw new RangeError(`StageProgress requires unique stage ids; "${d.id}" is repeated.`);
    }
    seen.add(d.id);
    const weight = d.weight ?? 1;
    if (!Number.isFinite(weight) || weight <= 0) {
      throw new RangeError(`Stage "${d.id}" weight must be a positive finite number.`);
    }
    return {
      id: d.id,
      label: d.label,
      weight,
      status: 'pending',
      completed: 0,
      total: d.total !== undefined && Number.isFinite(d.total) && d.total > 0 ? d.total : undefined,
      error: undefined
    };
  });

  let stages = initial.map((s) => ({ ...s }));
  const listeners = new Set<(snapshot: StageProgressSnapshot) => void>();
  let snapshot = computeStageSnapshot(stages);

  const emit = () => {
    snapshot = computeStageSnapshot(stages);
    for (const listener of [...listeners]) listener(snapshot);
  };

  const find = (id: string) => stages.find((s) => s.id === id);

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start(id) {
      const stage = find(id);
      if (!stage || stage.status === 'completed') return;
      stage.status = 'active';
      emit();
    },
    update(id, completed, total) {
      const stage = find(id);
      if (!stage || stage.status === 'completed' || stage.status === 'skipped') return;
      if (total !== undefined && Number.isFinite(total) && total > 0) stage.total = total;
      if (Number.isFinite(completed) && completed >= 0) stage.completed = completed;
      if (stage.status === 'pending') stage.status = 'active';
      emit();
    },
    complete(id) {
      const stage = find(id);
      if (!stage || stage.status === 'completed') return;
      stage.status = 'completed';
      if (stage.total !== undefined) stage.completed = stage.total;
      emit();
    },
    skip(id) {
      const stage = find(id);
      if (!stage || stage.status === 'completed') return;
      stage.status = 'skipped';
      emit();
    },
    fail(id, error) {
      const stage = find(id);
      if (!stage || stage.status === 'completed') return;
      stage.status = 'failed';
      stage.error = error;
      emit();
    },
    reset() {
      stages = initial.map((s) => ({ ...s }));
      emit();
    }
  };
}

export interface WorkflowBranchNode {
  id: string;
  label: string;
  dependencies?: readonly string[];
  weight?: number;
  total?: number;
}

export interface WorkflowGraphSnapshot {
  orderedIds: readonly string[];
  branches: Readonly<Record<string, StageState>>;
  busy: boolean;
  indeterminate: boolean;
  percent: number | undefined;
  failedIds: readonly string[];
}

export interface WorkflowGraph {
  getSnapshot: () => WorkflowGraphSnapshot;
  subscribe: (listener: (snapshot: WorkflowGraphSnapshot) => void) => () => void;
  startBranch: (id: string) => void;
  updateBranch: (id: string, completed: number, total?: number) => void;
  completeBranch: (id: string) => void;
  failBranch: (id: string, error?: unknown) => void;
  toAccessibleList: () => readonly string[];
}

const MAX_WORKFLOW_NODES = 64;

/**
 * Parallel workflow dependency graph view (F25).
 * Validates bounded DAG size and rejects cycles; presentation only, not a job scheduler.
 */
export function createWorkflowGraph(nodes: readonly WorkflowBranchNode[]): WorkflowGraph {
  if (nodes.length === 0 || nodes.length > MAX_WORKFLOW_NODES) {
    throw new RangeError(`Workflow graph must contain 1..${MAX_WORKFLOW_NODES} nodes.`);
  }
  const byId = new Map<string, WorkflowBranchNode>();
  for (const n of nodes) {
    if (byId.has(n.id)) throw new Error(`Duplicate workflow node "${n.id}".`);
    byId.set(n.id, n);
  }
  for (const n of nodes) {
    for (const dep of n.dependencies ?? []) {
      if (!byId.has(dep)) throw new Error(`Workflow node "${n.id}" depends on unknown node "${dep}".`);
    }
  }

  // Topological sort + cycle detection (Kahn / DFS)
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const orderedIds: string[] = [];
  const visit = (id: string) => {
    if (visited.has(id)) return;
    if (visiting.has(id)) throw new Error(`Cycle detected in workflow graph at "${id}".`);
    visiting.add(id);
    for (const dep of byId.get(id)!.dependencies ?? []) visit(dep);
    visiting.delete(id);
    visited.add(id);
    orderedIds.push(id);
  };
  for (const n of nodes) visit(n.id);

  const stageModel = createStageProgress(
    orderedIds.map((id) => {
      const n = byId.get(id)!;
      return { id: n.id, label: n.label, weight: n.weight, total: n.total };
    })
  );

  const mapSnapshot = (snap: StageProgressSnapshot): WorkflowGraphSnapshot => {
    // `Object.fromEntries` creates an own property for every id, including `__proto__`,
    // rather than letting a caller-selected key re-parent the snapshot object.
    const branches = Object.fromEntries(snap.stages.map((s) => [s.id, s]));
    const failedIds = snap.stages.filter((s) => s.status === 'failed').map((s) => s.id);
    return {
      orderedIds,
      branches,
      busy: snap.busy,
      indeterminate: snap.indeterminate,
      percent: snap.percent,
      failedIds
    };
  };

  return {
    getSnapshot: () => mapSnapshot(stageModel.getSnapshot()),
    subscribe(listener) {
      return stageModel.subscribe((snap) => listener(mapSnapshot(snap)));
    },
    startBranch: stageModel.start,
    updateBranch: stageModel.update,
    completeBranch: stageModel.complete,
    failBranch: stageModel.fail,
    toAccessibleList() {
      const snap = stageModel.getSnapshot();
      return snap.stages.map((s) => `${s.label}: ${s.status}`);
    }
  };
}
