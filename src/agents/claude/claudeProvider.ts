import { ProcessInfo } from '../../processes';
import { AgentProvider, AgentSession, AgentSessionRecord } from '../agentProvider';
import { CLAUDE_FLAGS } from '../catalog';
import { rebuildCommand, ShellKind } from '../commandLine';
import { RegistryEntry } from './registryEntry';
import { SessionRegistry } from './sessionRegistry';

export class ClaudeProvider implements AgentProvider {
  readonly id = 'claude';
  readonly displayName = 'Claude Code';
  readonly fidelity = 'exact-session';

  constructor(private readonly registry: SessionRegistry) {}

  async detect(processes: readonly ProcessInfo[]): Promise<AgentSession[]> {
    const byPid = new Map(processes.map((process) => [process.pid, process]));
    const entries = await this.registry.liveEntries();
    return entries.flatMap((entry) => sessionFor(entry, byPid.get(entry.pid)));
  }

  resumeCommand(executable: string, session: AgentSessionRecord, shell?: ShellKind): string {
    const target = session.sessionId === undefined ? ['--continue'] : ['--resume', session.sessionId];
    return rebuildCommand(executable, session.launchArgv, CLAUDE_FLAGS, target, shell);
  }
}

function sessionFor(entry: RegistryEntry, process: ProcessInfo | undefined): AgentSession[] {
  if (process === undefined) {
    return [];
  }
  return [{ agent: 'claude', pid: entry.pid, cwd: entry.cwd, sessionId: entry.sessionId, name: entry.name, launchArgv: process.argv }];
}
