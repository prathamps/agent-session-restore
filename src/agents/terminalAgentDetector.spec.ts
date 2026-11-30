import { describe, expect, it } from 'vitest';
import { ProcessInfo, ProcessTree } from '../processes';
import { AgentProvider } from './agentProvider';
import { CODEX } from './catalog';
import { LatestInDirectoryProvider } from './latestInDirectoryProvider';
import { TerminalAgentDetector } from './terminalAgentDetector';

function treeWith(...processes: ProcessInfo[]): ProcessTree {
  const byPid = new Map(processes.map((process) => [process.pid, process]));
  return {
    nodes: async () => processes,
    argvOf: (pid) => byPid.get(pid)?.argv ?? [],
    cwdOf: (pid) => byPid.get(pid)?.cwd,
    isAlive: (pid) => byPid.has(pid),
  };
}

describe('terminal ownership is determined independently of a successful session registry lookup', () => {
  it('does not send a second resume to a live agent even when its exact session cannot be read', async () => {
    const tree = treeWith({ pid: 100, ppid: 1, argv: ['pwsh.exe'] }, { pid: 200, ppid: 100, argv: ['copilot.exe'] });
    const provider = { id: 'copilot', detect: async () => [] } as unknown as AgentProvider;
    const detector = new TerminalAgentDetector(tree, [provider]);

    expect(await detector.sessionsByShell(new Set([100]))).toEqual(new Map());
    expect(await detector.hasLiveAgent(100)).toBe(true);
    expect(await detector.hasLiveAgent(999)).toBe(false);
  });

  it('uses terminal-reported working directories when Windows cannot read a process cwd', async () => {
    const tree = treeWith({ pid: 100, ppid: 1, argv: ['pwsh.exe'] }, { pid: 200, ppid: 100, argv: ['codex.exe'] });
    const detector = new TerminalAgentDetector(tree, [new LatestInDirectoryProvider(CODEX)]);

    const sessions = await detector.sessionsByShell(new Set([100]), new Map([[100, 'C:\\work']]));

    expect(sessions.get(100)?.cwd).toBe('C:\\work');
  });

  it('recognises an agent started directly as the terminal process', async () => {
    const tree = treeWith({ pid: 200, ppid: 1, argv: ['codex.exe'], cwd: 'C:\\work' });
    const detector = new TerminalAgentDetector(tree, [new LatestInDirectoryProvider(CODEX)]);

    expect((await detector.sessionsByShell(new Set([200]))).get(200)?.pid).toBe(200);
    expect(await detector.hasLiveAgent(200)).toBe(true);
  });

  it('offers only known shells with no descendant processes for reuse', async () => {
    const tree = treeWith(
      { pid: 100, ppid: 1, argv: ['pwsh.exe'] },
      { pid: 101, ppid: 1, argv: ['pwsh.exe'] },
      { pid: 200, ppid: 101, argv: ['node.exe', 'build.js'] },
      { pid: 300, ppid: 1, argv: ['copilot.exe'] },
    );
    const detector = new TerminalAgentDetector(tree, []);

    expect(await detector.idleShellPids(new Set([100, 101, 300, 999]))).toEqual(new Set([100]));
  });
});
