import { AgentSession, AgentSessionRecord, isAgentId, toSessionRecord } from '../agents';
import { isSessionId } from '../agents/sessionId';

export interface TerminalRecord {
  readonly name: string;
  readonly cwd?: string;
  readonly agent?: AgentSessionRecord;
}

export interface Snapshot {
  readonly version: 2;
  readonly savedAt: number;
  readonly terminals: TerminalRecord[];
}

export interface LiveTerminal {
  readonly name: string;
  readonly shellPid?: number;
  readonly cwd?: string;
}

export type ShellCwdLookup = (shellPid: number) => string | undefined;

export function shellPidsOf(terminals: readonly LiveTerminal[]): Set<number> {
  return new Set(terminals.flatMap((terminal) => (terminal.shellPid === undefined ? [] : [terminal.shellPid])));
}

export function shellCwdsOf(terminals: readonly LiveTerminal[]): Map<number, string> {
  return new Map(terminals.flatMap((terminal) =>
    terminal.shellPid !== undefined && terminal.cwd !== undefined ? [[terminal.shellPid, terminal.cwd] as const] : [],
  ));
}

export function buildSnapshot(
  terminals: readonly LiveTerminal[],
  sessionsByShell: ReadonlyMap<number, AgentSession>,
  shellCwd: ShellCwdLookup,
  savedAt: number,
): Snapshot {
  return {
    version: 2,
    savedAt,
    terminals: terminals.map((terminal) => describeTerminal(terminal, sessionsByShell, shellCwd)),
  };
}

function describeTerminal(
  terminal: LiveTerminal,
  sessionsByShell: ReadonlyMap<number, AgentSession>,
  shellCwd: ShellCwdLookup,
): TerminalRecord {
  const session = terminal.shellPid === undefined ? undefined : sessionsByShell.get(terminal.shellPid);
  const cwd = resolveCwd(terminal, session, shellCwd);
  if (session === undefined) {
    return { name: terminal.name, cwd };
  }
  return { name: terminal.name, cwd, agent: toSessionRecord(session) };
}

function resolveCwd(terminal: LiveTerminal, session: AgentSession | undefined, shellCwd: ShellCwdLookup): string | undefined {
  return session?.cwd ?? terminal.cwd ?? (terminal.shellPid === undefined ? undefined : shellCwd(terminal.shellPid));
}

export function isSnapshot(value: unknown): value is Snapshot {
  if (!isRecord(value)) {
    return false;
  }
  return value.version === 2 && Array.isArray(value.terminals) && value.terminals.every(isTerminalRecord);
}

function isTerminalRecord(value: unknown): value is TerminalRecord {
  return isRecord(value) && typeof value.name === 'string' && (value.agent === undefined || isAgentSessionRecord(value.agent));
}

function isAgentSessionRecord(value: unknown): value is AgentSessionRecord {
  if (!isRecord(value) || !isAgentId(value.agent) || !Array.isArray(value.launchArgv)) {
    return false;
  }
  return value.launchArgv.every((token: unknown) => typeof token === 'string') && hasValidSessionId(value);
}

function hasValidSessionId(value: Record<string, unknown>): boolean {
  return value.sessionId === undefined || isSessionId(value.sessionId);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
