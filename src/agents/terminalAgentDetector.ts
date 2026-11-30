import { ProcessInfo, ProcessNode, ProcessTree } from '../processes';
import { descendantsOf, groupByOwningShell, owningShell, parentLookup } from '../processes/processTree';
import { AgentProvider, AgentSession } from './agentProvider';
import { programName } from './commandLine';

export class TerminalAgentDetector {
  constructor(
    private readonly tree: ProcessTree,
    private readonly providers: readonly AgentProvider[],
  ) {}

  async sessionsByShell(shellPids: ReadonlySet<number>, shellCwds: ReadonlyMap<number, string> = new Map()): Promise<Map<number, AgentSession>> {
    const nodes = await this.tree.nodes();
    const parents = parentLookup(nodes);
    const candidates = processesUnder(shellPids, nodes).map((node) => {
      const shell = owningShell(node.pid, shellPids, parents);
      return this.describe(node, shell === undefined ? undefined : shellCwds.get(shell));
    });
    const detected = await Promise.all(this.providers.map((provider) => provider.detect(candidates)));
    return groupByOwningShell(detected.flat(), shellPids, parents);
  }

  shellPathOf(pid: number): string | undefined {
    return this.tree.argvOf(pid)[0];
  }

  async hasLiveAgent(shellPid: number): Promise<boolean> {
    const nodes = await this.tree.nodes();
    return processesUnder(new Set([shellPid]), nodes).some((node) => {
      const name = programName(this.tree.argvOf(node.pid));
      return this.providers.some((provider) => provider.id === name);
    });
  }

  async idleShellPids(shellPids: ReadonlySet<number>): Promise<Set<number>> {
    const nodes = await this.tree.nodes();
    return new Set([...shellPids].filter((pid) => this.isIdleShell(pid, nodes)));
  }

  private isIdleShell(pid: number, nodes: readonly ProcessNode[]): boolean {
    const name = programName(this.tree.argvOf(pid));
    const shells = ['pwsh', 'powershell', 'cmd', 'bash', 'zsh', 'fish', 'sh'];
    return shells.includes(name ?? '') && descendantsOf(new Set([pid]), nodes).length === 0;
  }

  private describe(node: ProcessNode, fallbackCwd: string | undefined): ProcessInfo {
    return {
      ...node,
      argv: this.tree.argvOf(node.pid),
      cwd: this.tree.cwdOf(node.pid) ?? fallbackCwd,
      startedAt: this.tree.startedAtOf?.(node.pid),
    };
  }
}

function processesUnder(shellPids: ReadonlySet<number>, nodes: readonly ProcessNode[]): ProcessNode[] {
  return [...nodes.filter((node) => shellPids.has(node.pid)), ...descendantsOf(shellPids, nodes)];
}
