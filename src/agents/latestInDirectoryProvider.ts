import { ProcessInfo } from '../processes';
import { AgentId, AgentProvider, AgentSession, AgentSessionRecord } from './agentProvider';
import { FlagPolicy, programName, rebuildCommand, ShellKind } from './commandLine';

export interface LatestInDirectorySpec {
  readonly id: AgentId;
  readonly displayName: string;
  readonly programNames: readonly string[];
  readonly resumeArgs: readonly string[];
  readonly flags: FlagPolicy;
}

export class LatestInDirectoryProvider implements AgentProvider {
  readonly id: AgentId;
  readonly displayName: string;
  readonly fidelity = 'latest-in-directory';

  constructor(private readonly spec: LatestInDirectorySpec) {
    this.id = spec.id;
    this.displayName = spec.displayName;
  }

  detect(processes: readonly ProcessInfo[]): Promise<AgentSession[]> {
    const sessions = processes.filter((process) => this.launches(process)).flatMap((process) => this.sessionOf(process));
    return Promise.resolve(sessions);
  }

  resumeCommand(executable: string, session: AgentSessionRecord, shell?: ShellKind): string {
    return rebuildCommand(executable, session.launchArgv, this.spec.flags, this.spec.resumeArgs, shell);
  }

  private launches(process: ProcessInfo): boolean {
    const program = programName(process.argv);
    return program !== undefined && this.spec.programNames.includes(program);
  }

  private sessionOf(process: ProcessInfo): AgentSession[] {
    if (process.cwd === undefined) {
      return [];
    }
    return [{ agent: this.id, pid: process.pid, cwd: process.cwd, launchArgv: process.argv }];
  }
}
