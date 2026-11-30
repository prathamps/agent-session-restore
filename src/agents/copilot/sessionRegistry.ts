import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { isSessionId } from '../sessionId';

export interface CopilotSessionEntry {
  readonly pid: number;
  readonly sessionId: string;
  readonly cwd: string;
  readonly acquiredAt: number;
}

interface SessionStart {
  readonly sessionId: string;
  readonly cwd: string;
}

const LOCK_NAME = /^inuse\.([1-9]\d*)\.lock$/;
const HEADER_BYTES = 64 * 1024;

export function copilotSessionsDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(env.COPILOT_HOME ?? path.join(os.homedir(), '.copilot'), 'session-state');
}

export class CopilotSessionRegistry {
  constructor(private readonly directory: string) {}

  async entriesFor(pids: ReadonlySet<number>): Promise<CopilotSessionEntry[]> {
    if (pids.size === 0) {
      return [];
    }
    const directories = (await listDirectory(this.directory)).filter(isSessionId);
    const entries = await Promise.all(directories.map((id) => this.readSession(id, pids)));
    return entries.flat();
  }

  private async readSession(sessionId: string, pids: ReadonlySet<number>): Promise<CopilotSessionEntry[]> {
    const directory = path.join(this.directory, sessionId);
    const locks = (await listDirectory(directory)).filter((name) => pids.has(pidFromLock(name)));
    if (locks.length === 0) {
      return [];
    }
    const header = await readSessionStart(directory);
    if (header?.sessionId !== sessionId) {
      return [];
    }
    const entries = await Promise.all(locks.map((name) => readLock(directory, name, header)));
    return entries.filter((entry): entry is CopilotSessionEntry => entry !== undefined);
  }
}

function pidFromLock(name: string): number {
  return Number(LOCK_NAME.exec(name)?.[1]);
}

async function readLock(directory: string, name: string, header: SessionStart): Promise<CopilotSessionEntry | undefined> {
  const pid = pidFromLock(name);
  try {
    const file = path.join(directory, name);
    const [owner, stat] = await Promise.all([fs.readFile(file, 'utf8'), fs.stat(file), fs.stat(file.replace(/\.lock$/, '.hold'))]);
    return owner.trim() === String(pid) ? { ...header, pid, acquiredAt: stat.mtimeMs } : undefined;
  } catch {
    return undefined;
  }
}

async function listDirectory(directory: string): Promise<string[]> {
  try {
    return await fs.readdir(directory);
  } catch (error) {
    if (isMissing(error)) {
      return [];
    }
    throw error;
  }
}

async function readSessionStart(directory: string): Promise<SessionStart | undefined> {
  try {
    return await readHeader(path.join(directory, 'events.jsonl'));
  } catch {
    return undefined;
  }
}

async function readHeader(file: string): Promise<SessionStart | undefined> {
  const handle = await fs.open(file, 'r');
  try {
    const buffer = Buffer.alloc(HEADER_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    const line = buffer.subarray(0, bytesRead).toString('utf8').split('\n', 1)[0] ?? '';
    return parseSessionStart(line);
  } finally {
    await handle.close();
  }
}

export function parseSessionStart(json: string): SessionStart | undefined {
  const data = sessionStartData(JSON.parse(json));
  if (data === undefined || !isSessionId(data.sessionId) || !isRecord(data.context) || typeof data.context.cwd !== 'string') {
    return undefined;
  }
  return { sessionId: data.sessionId, cwd: data.context.cwd };
}

function sessionStartData(event: unknown): Record<string, unknown> | undefined {
  return isRecord(event) && event.type === 'session.start' && isRecord(event.data) ? event.data : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isMissing(error: unknown): boolean {
  return isRecord(error) && error.code === 'ENOENT';
}
