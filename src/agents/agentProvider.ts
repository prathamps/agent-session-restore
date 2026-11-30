import { ProcessInfo } from '../processes';
import { ShellKind } from './commandLine';

export const AGENT_IDS = ['claude', 'codex', 'copilot', 'gemini', 'opencode'] as const;

export type AgentId = (typeof AGENT_IDS)[number];

export type ResumeFidelity = 'exact-session' | 'latest-in-directory';

export interface AgentSessionRecord {
  readonly agent: AgentId;
  readonly sessionId?: string;
  readonly name?: string;
  readonly launchArgv: string[];
}

export interface AgentSession extends AgentSessionRecord {
  readonly pid: number;
  readonly cwd: string;
}

export interface AgentProvider {
  readonly id: AgentId;
  readonly displayName: string;
  readonly fidelity: ResumeFidelity;
  detect(processes: readonly ProcessInfo[]): Promise<AgentSession[]>;
  resumeCommand(executable: string, session: AgentSessionRecord, shell?: ShellKind): string;
}

export function isAgentId(value: unknown): value is AgentId {
  return typeof value === 'string' && AGENT_IDS.some((id) => id === value);
}

export function toSessionRecord(session: AgentSession): AgentSessionRecord {
  const { agent, sessionId, name, launchArgv } = session;
  return { agent, sessionId, name, launchArgv };
}
