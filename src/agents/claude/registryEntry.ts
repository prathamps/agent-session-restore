import { isSessionId } from '../sessionId';

export interface RegistryEntry {
  readonly pid: number;
  readonly sessionId: string;
  readonly cwd: string;
  readonly name?: string;
}

export function parseRegistryEntry(json: string): RegistryEntry | undefined {
  const entry = parseJson(json);
  return isRecord(entry) ? toRegistryEntry(entry) : undefined;
}

function toRegistryEntry(entry: Record<string, unknown>): RegistryEntry | undefined {
  const { pid, sessionId, cwd, name } = entry;
  if (!isPid(pid) || !isSessionId(sessionId) || typeof cwd !== 'string') {
    return undefined;
  }
  return { pid, sessionId, cwd, name: optionalString(name) };
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function isPid(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseJson(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}
