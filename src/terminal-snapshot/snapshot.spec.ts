import { describe, expect, it } from 'vitest';
import { AgentSession } from '../agents';
import { buildSnapshot, isSnapshot, shellPidsOf } from './snapshot';

const NOW = 1_789_000_000_000;
const SESSION = 'aaaaaaaa-0000-0000-0000-000000000001';

const claude = (pid: number, cwd: string, sessionId = SESSION): AgentSession => ({
  agent: 'claude',
  pid,
  cwd,
  sessionId,
  name: 'api-3f',
  launchArgv: ['claude', '--dangerously-skip-permissions'],
});

const codex = (pid: number, cwd: string): AgentSession => ({ agent: 'codex', pid, cwd, launchArgv: ['codex'] });

const byShell = (...pairs: Array<[shellPid: number, session: AgentSession]>): Map<number, AgentSession> => new Map(pairs);

const noShellCwd = (): undefined => undefined;

describe('the snapshot records every open terminal and the agent session inside it', () => {
  it('is empty when no terminals are open', () => {
    expect(buildSnapshot([], byShell(), noShellCwd, NOW)).toEqual({ version: 2, savedAt: NOW, terminals: [] });
  });

  it('records a plain terminal with the directory its shell is in', () => {
    const snapshot = buildSnapshot([{ name: 'zsh', shellPid: 100 }], byShell(), () => '/home/dev/api', NOW);

    expect(snapshot.terminals).toEqual([{ name: 'zsh', cwd: '/home/dev/api' }]);
  });

  it('prefers the directory reported by the terminal itself over the shell process', () => {
    const snapshot = buildSnapshot([{ name: 'zsh', shellPid: 100, cwd: '/home/dev/web' }], byShell(), () => '/home/dev', NOW);

    expect(snapshot.terminals[0]?.cwd).toBe('/home/dev/web');
  });

  it('records the agent, its session, name, launch arguments and the directory it must be resumed from', () => {
    const snapshot = buildSnapshot([{ name: 'claude', shellPid: 100, cwd: '/home/dev' }], byShell([100, claude(200, '/home/dev/api')]), noShellCwd, NOW);

    expect(snapshot.terminals).toEqual([
      {
        name: 'claude',
        cwd: '/home/dev/api',
        agent: { agent: 'claude', sessionId: SESSION, name: 'api-3f', launchArgv: ['claude', '--dangerously-skip-permissions'] },
      },
    ]);
  });

  it('records an agent that has no session id, so it can still be resumed by directory', () => {
    const snapshot = buildSnapshot([{ name: 'codex', shellPid: 100 }], byShell([100, codex(300, '/home/dev/api')]), noShellCwd, NOW);

    expect(snapshot.terminals[0]?.agent).toEqual({ agent: 'codex', sessionId: undefined, name: undefined, launchArgv: ['codex'] });
  });

  it('keeps two terminals in the same directory attached to their own sessions', () => {
    const snapshot = buildSnapshot(
      [
        { name: 'one', shellPid: 100, cwd: '/home/dev' },
        { name: 'two', shellPid: 101, cwd: '/home/dev' },
      ],
      byShell([100, claude(200, '/home/dev', 'aaaaaaaa-0000-0000-0000-000000000001')], [101, claude(201, '/home/dev', 'aaaaaaaa-0000-0000-0000-000000000002')]),
      noShellCwd,
      NOW,
    );

    expect(snapshot.terminals.map((terminal) => terminal.agent?.sessionId)).toEqual([
      'aaaaaaaa-0000-0000-0000-000000000001',
      'aaaaaaaa-0000-0000-0000-000000000002',
    ]);
  });

  it('records a terminal whose shell pid is not known yet', () => {
    expect(buildSnapshot([{ name: 'starting' }], byShell(), noShellCwd, NOW).terminals).toEqual([{ name: 'starting' }]);
  });

  it('collects the shell pids of the terminals that have one', () => {
    expect(shellPidsOf([{ name: 'a', shellPid: 1 }, { name: 'b' }, { name: 'c', shellPid: 3 }])).toEqual(new Set([1, 3]));
  });
});

describe('only a well-formed saved snapshot is trusted on startup', () => {
  it('accepts a snapshot written by this extension', () => {
    const snapshot = { version: 2, savedAt: NOW, terminals: [{ name: 'zsh', cwd: '/x', agent: { agent: 'codex', launchArgv: ['codex'] } }] };

    expect(isSnapshot(snapshot)).toBe(true);
  });

  it('rejects storage from an earlier version', () => {
    expect(isSnapshot({ version: 1, savedAt: NOW, terminals: [] })).toBe(false);
  });

  it('rejects a terminal list with a nameless entry', () => {
    expect(isSnapshot({ version: 2, savedAt: NOW, terminals: [{ cwd: '/x' }] })).toBe(false);
  });

  it('rejects a terminal recorded with an agent this build does not know', () => {
    expect(isSnapshot({ version: 2, savedAt: NOW, terminals: [{ name: 'x', agent: { agent: 'aider', launchArgv: [] } }] })).toBe(false);
  });

  it('rejects anything that is not an object', () => {
    expect(isSnapshot('snapshot')).toBe(false);
    expect(isSnapshot(undefined)).toBe(false);
  });

  it('rejects malformed saved session IDs and non-string launch arguments before restoration', () => {
    const snapshot = (agent: unknown): unknown => ({ version: 2, savedAt: NOW, terminals: [{ name: 'copilot', agent }] });

    expect(isSnapshot(snapshot({ agent: 'copilot', sessionId: 'latest; command', launchArgv: [] }))).toBe(false);
    expect(isSnapshot(snapshot({ agent: 'copilot', sessionId: SESSION, launchArgv: [1] }))).toBe(false);
  });
});
