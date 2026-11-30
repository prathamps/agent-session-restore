import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CopilotSessionRegistry, copilotSessionsDir, parseSessionStart } from './sessionRegistry';

const SESSION = 'aaaaaaaa-0000-0000-0000-000000000001';
const OTHER = 'aaaaaaaa-0000-0000-0000-000000000002';
const cwd = 'C:\\work\\my project';
const header = (sessionId = SESSION): string => JSON.stringify({ type: 'session.start', data: { sessionId, context: { cwd } } });
let directory: string;

beforeEach(async () => { directory = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-restore-copilot-')); });
afterEach(async () => { await fs.rm(directory, { recursive: true, force: true }); });

async function writeSession(sessionId = SESSION, pid = 200): Promise<string> {
  const folder = path.join(directory, sessionId);
  await fs.mkdir(folder);
  await fs.writeFile(path.join(folder, 'events.jsonl'), `${header(sessionId)}\nnot conversation metadata\n`);
  await fs.writeFile(path.join(folder, `inuse.${pid}.lock`), `${pid}\n`);
  await fs.writeFile(path.join(folder, `inuse.${pid}.hold`), '');
  return folder;
}

describe('Copilot session discovery reads local ownership metadata, not conversation history or recency', () => {
  it('reads owned sessions for candidate processes and ignores sessions belonging to other processes', async () => {
    await writeSession();
    await writeSession(OTHER, 201);

    expect(await new CopilotSessionRegistry(directory).entriesFor(new Set([200]))).toEqual([
      { pid: 200, sessionId: SESSION, cwd, acquiredAt: expect.any(Number) },
    ]);
  });

  it('observes an interactive session switch on the next poll', async () => {
    const folder = await writeSession();
    const registry = new CopilotSessionRegistry(directory);
    expect((await registry.entriesFor(new Set([200])))[0]?.sessionId).toBe(SESSION);
    await fs.unlink(path.join(folder, 'inuse.200.lock'));
    await writeSession(OTHER);

    expect((await registry.entriesFor(new Set([200])))[0]?.sessionId).toBe(OTHER);
  });

  it('ignores mismatched owners, missing hold files and invalid session directories', async () => {
    const folder = await writeSession();
    await fs.writeFile(path.join(folder, 'inuse.200.lock'), '201');
    expect(await new CopilotSessionRegistry(directory).entriesFor(new Set([200]))).toEqual([]);
    await fs.writeFile(path.join(folder, 'inuse.200.lock'), '200');
    await fs.unlink(path.join(folder, 'inuse.200.hold'));
    await fs.mkdir(path.join(directory, 'not-a-session'));

    expect(await new CopilotSessionRegistry(directory).entriesFor(new Set([200]))).toEqual([]);
  });

  it('ignores truncated metadata or a header naming a different session', async () => {
    const folder = await writeSession();
    const file = path.join(folder, 'events.jsonl');
    await fs.writeFile(file, '{"type":');
    expect(await new CopilotSessionRegistry(directory).entriesFor(new Set([200]))).toEqual([]);
    await fs.writeFile(file, header(OTHER));

    expect(await new CopilotSessionRegistry(directory).entriesFor(new Set([200]))).toEqual([]);
  });

  it('handles an absent registry or an empty process set', async () => {
    const registry = new CopilotSessionRegistry(path.join(directory, 'missing'));

    expect(await registry.entriesFor(new Set([200]))).toEqual([]);
    expect(await registry.entriesFor(new Set())).toEqual([]);
  });

  it('honours COPILOT_HOME and accepts only session-start metadata with a UUID and directory', () => {
    expect(copilotSessionsDir({ COPILOT_HOME: directory })).toBe(path.join(directory, 'session-state'));
    expect(parseSessionStart(header())).toEqual({ sessionId: SESSION, cwd });
    expect(parseSessionStart('{"type":"session.resume","data":{}}')).toBeUndefined();
    expect(parseSessionStart('{"type":"session.start","data":{"sessionId":"bad","context":{"cwd":"x"}}}')).toBeUndefined();
  });
});
