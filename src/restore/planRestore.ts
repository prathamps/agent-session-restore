import { TerminalRecord } from '../terminal-snapshot/snapshot';

export type RestoreAction =
  | { readonly kind: 'create'; readonly record: TerminalRecord }
  | { readonly kind: 'resume-in-existing'; readonly record: TerminalRecord; readonly existingIndex: number };

export interface ExistingTerminal {
  readonly name: string;
  readonly reusable?: boolean;
}

export function planRestore(saved: readonly TerminalRecord[], existing: readonly ExistingTerminal[]): RestoreAction[] {
  const unclaimed: Array<ExistingTerminal | undefined> = [...existing];
  const namedMatches = saved.map((record) => claimNamed(record, unclaimed));
  return saved.flatMap<RestoreAction>((record, index) => {
    const existingIndex = namedMatches[index] ?? claimIdleShell(record, unclaimed);
    if (existingIndex === -1) {
      return [{ kind: 'create', record }];
    }
    return record.agent === undefined ? [] : [{ kind: 'resume-in-existing', record, existingIndex }];
  });
}

function claimNamed(record: TerminalRecord, unclaimed: Array<ExistingTerminal | undefined>): number | undefined {
  const index = unclaimed.findIndex((terminal) => terminal?.name === record.name);
  return index === -1 ? undefined : claim(index, unclaimed);
}

function claimIdleShell(record: TerminalRecord, unclaimed: Array<ExistingTerminal | undefined>): number {
  return record.agent === undefined ? -1 : claim(unclaimed.findIndex((terminal) => terminal?.reusable === true), unclaimed);
}

function claim(index: number, unclaimed: Array<ExistingTerminal | undefined>): number {
  if (index !== -1) {
    unclaimed[index] = undefined;
  }
  return index;
}
