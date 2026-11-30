export interface ProcessNode {
  readonly pid: number;
  readonly ppid: number;
}

export interface ProcessInfo extends ProcessNode {
  readonly argv: string[];
  readonly cwd?: string;
  readonly startedAt?: number;
}

export interface ProcessTree {
  nodes(): Promise<ProcessNode[]>;
  argvOf(pid: number): string[];
  cwdOf(pid: number): string | undefined;
  isAlive(pid: number): boolean;
  startedAtOf?(pid: number): number | undefined;
}

export type ParentLookup = (pid: number) => number | undefined;

const MAX_ANCESTOR_DEPTH = 32;

export function parentLookup(nodes: readonly ProcessNode[]): ParentLookup {
  const parents = new Map(nodes.map((node) => [node.pid, node.ppid]));
  return (pid) => parents.get(pid);
}

export function descendantsOf(roots: ReadonlySet<number>, nodes: readonly ProcessNode[]): ProcessNode[] {
  const childrenByParent = groupChildren(nodes);
  const found: ProcessNode[] = [];
  const visited = new Set<number>(roots);
  const queue = [...roots];
  while (queue.length > 0) {
    const pid = queue.shift();
    for (const child of childrenByParent.get(pid ?? -1) ?? []) {
      visitChild(child, visited, found, queue);
    }
  }
  return found;
}

function visitChild(child: ProcessNode, visited: Set<number>, found: ProcessNode[], queue: number[]): void {
  if (visited.has(child.pid)) {
    return;
  }
  visited.add(child.pid);
  found.push(child);
  queue.push(child.pid);
}

function groupChildren(nodes: readonly ProcessNode[]): Map<number, ProcessNode[]> {
  const childrenByParent = new Map<number, ProcessNode[]>();
  for (const node of nodes) {
    const siblings = childrenByParent.get(node.ppid) ?? [];
    siblings.push(node);
    childrenByParent.set(node.ppid, siblings);
  }
  return childrenByParent;
}

export function owningShell(pid: number, shellPids: ReadonlySet<number>, parentOf: ParentLookup): number | undefined {
  let current: number | undefined = pid;
  for (let depth = 0; current !== undefined && depth < MAX_ANCESTOR_DEPTH; depth++) {
    if (shellPids.has(current)) {
      return current;
    }
    current = parentOf(current);
  }
  return undefined;
}

export function groupByOwningShell<T extends { readonly pid: number }>(
  items: readonly T[],
  shellPids: ReadonlySet<number>,
  parentOf: ParentLookup,
): Map<number, T> {
  const byShell = new Map<number, T>();
  for (const item of items) {
    const shell = owningShell(item.pid, shellPids, parentOf);
    if (shell !== undefined && !byShell.has(shell)) {
      byShell.set(shell, item);
    }
  }
  return byShell;
}
