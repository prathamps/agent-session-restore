import { describe, expect, it } from 'vitest';
import { ProcessInfo } from '../../processes';
import { CopilotProvider } from './copilotProvider';
import { CopilotSessionEntry, CopilotSessionRegistry } from './sessionRegistry';

const SESSION = 'aaaaaaaa-0000-0000-0000-000000000001';
const OTHER = 'aaaaaaaa-0000-0000-0000-000000000002';
const cwd = 'C:\\Users\\dev\\project';
const entry = (pid: number, sessionId = SESSION, acquiredAt = 2000): CopilotSessionEntry => ({ pid, sessionId, cwd, acquiredAt });
const process = (pid: number, argv = ['copilot.exe'], startedAt = 1000): ProcessInfo => ({ pid, ppid: 100, argv, startedAt });
const registryWith = (...entries: CopilotSessionEntry[]): CopilotSessionRegistry =>
  ({ entriesFor: async () => entries }) as unknown as CopilotSessionRegistry;

describe('Copilot terminals retain their exact conversations instead of selecting the latest session', () => {
  it('associates two terminals in the same directory with their own process-owned sessions', async () => {
    const provider = new CopilotProvider(registryWith(entry(200), entry(201, OTHER)));
    const sessions = await provider.detect([process(200), process(201)]);

    expect(sessions.map(({ pid, sessionId }) => ({ pid, sessionId }))).toEqual([
      { pid: 200, sessionId: SESSION }, { pid: 201, sessionId: OTHER },
    ]);
    expect(sessions[0]?.cwd).toBe(cwd);
  });

  it('uses the current owned session after an interactive switch rather than the original resume argument', async () => {
    const provider = new CopilotProvider(registryWith(entry(200, OTHER)));
    const [session] = await provider.detect([process(200, ['copilot.exe', '--resume', SESSION, '--model', 'big'])]);

    expect(session?.sessionId).toBe(OTHER);
    expect(provider.resumeCommand('copilot', session!)).toBe(`copilot --resume ${OTHER} --model big`);
  });

  it('rejects stale locks left before the current process was created', async () => {
    const provider = new CopilotProvider(registryWith(entry(200, SESSION, 999)));

    expect(await provider.detect([process(200)])).toEqual([]);
  });

  it('does not guess when no session or more than one session is owned by a process', async () => {
    expect(await new CopilotProvider(registryWith()).detect([process(200)])).toEqual([]);
    expect(await new CopilotProvider(registryWith(entry(200), entry(200, OTHER))).detect([process(200)])).toEqual([]);
  });

  it('ignores a lock belonging to an unrelated process or a Copilot bootstrap helper', async () => {
    const provider = new CopilotProvider(registryWith(entry(200)));

    expect(await provider.detect([process(200, ['node.exe', 'build.js']), process(201)])).toEqual([]);
  });

  it('removes all previous session targets and prompts while retaining launch options', () => {
    const provider = new CopilotProvider(registryWith());

    expect(provider.resumeCommand('copilot', {
      agent: 'copilot', sessionId: SESSION,
      launchArgv: ['copilot.exe', '--continue', '--session-id=old', '-r', OTHER, '-p', 'do not replay', '--allow-all', '--model', 'big'],
    })).toBe(`copilot --resume ${SESSION} --allow-all --model big`);
  });

  it('refuses legacy or malformed targets instead of falling back to the latest conversation', () => {
    const provider = new CopilotProvider(registryWith());

    expect(() => provider.resumeCommand('copilot', { agent: 'copilot', launchArgv: [] })).toThrow('No exact Copilot session ID');
    expect(() => provider.resumeCommand('copilot', { agent: 'copilot', sessionId: 'not-a-uuid', launchArgv: [] })).toThrow();
  });
});
