import { ProcessInfo } from '../../processes';
import { AgentProvider, AgentSession, AgentSessionRecord } from '../agentProvider';
import { COPILOT } from '../catalog';
import { programName, rebuildCommand, ShellKind } from '../commandLine';
import { isSessionId } from '../sessionId';
import { CopilotSessionEntry, CopilotSessionRegistry } from './sessionRegistry';

export class CopilotProvider implements AgentProvider {
  readonly id = 'copilot';
  readonly displayName = 'GitHub Copilot CLI';
  readonly fidelity = 'exact-session';

  constructor(private readonly registry: CopilotSessionRegistry) {}

  async detect(processes: readonly ProcessInfo[]): Promise<AgentSession[]> {
    const candidates = processes.filter((process) => programName(process.argv) === 'copilot');
    const entries = await this.registry.entriesFor(new Set(candidates.map((process) => process.pid)));
    return candidates.flatMap((process) => sessionsFor(process, entries));
  }

  resumeCommand(executable: string, session: AgentSessionRecord, shell?: ShellKind): string {
    if (!isSessionId(session.sessionId)) {
      throw new Error('No exact Copilot session ID was saved; refusing to resume an unrelated latest session.');
    }
    return rebuildCommand(executable, session.launchArgv, COPILOT.flags, ['--resume', session.sessionId], shell);
  }
}

function sessionsFor(process: ProcessInfo, entries: readonly CopilotSessionEntry[]): AgentSession[] {
  const owned = entries.filter((entry) => entry.pid === process.pid && entry.acquiredAt >= (process.startedAt ?? 0));
  const entry = owned.length === 1 ? owned[0] : undefined;
  if (entry === undefined) {
    return [];
  }
  return [{ agent: 'copilot', pid: process.pid, sessionId: entry.sessionId, cwd: entry.cwd, launchArgv: process.argv }];
}
