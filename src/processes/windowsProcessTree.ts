import { execFile } from 'node:child_process';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { isProcessAlive } from './processAlive';
import { ProcessInfo, ProcessNode, ProcessTree } from './processTree';
import { parseWindowsCommandLine } from './windowsCommandLine';

const execFileAsync = promisify(execFile);
const QUERY = [
  '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
  '$ErrorActionPreference = "Stop"',
  'ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process | ForEach-Object { ' +
  '@{ pid = $_.ProcessId; ppid = $_.ParentProcessId; commandLine = $_.CommandLine; ' +
  'startedAt = if ($null -ne $_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } } })',
].join('; ');

export class WindowsProcessTree implements ProcessTree {
  private processes = new Map<number, ProcessInfo>();

  constructor(private readonly query: () => Promise<string> = queryProcesses) {}

  async nodes(): Promise<ProcessNode[]> {
    const processes = parseWindowsProcesses(await this.query());
    this.processes = new Map(processes.map((process) => [process.pid, process]));
    return processes.map(({ pid, ppid }) => ({ pid, ppid }));
  }

  argvOf(pid: number): string[] {
    return this.processes.get(pid)?.argv ?? [];
  }

  cwdOf(): undefined {
    return undefined;
  }

  startedAtOf(pid: number): number | undefined {
    return this.processes.get(pid)?.startedAt;
  }

  isAlive(pid: number): boolean {
    return isProcessAlive(pid);
  }
}

export function parseWindowsProcesses(json: string): ProcessInfo[] {
  const parsed: unknown = JSON.parse(json);
  const entries = Array.isArray(parsed) ? parsed : [parsed];
  return entries.filter(isProcessRecord).map((entry) => ({
    pid: entry.pid,
    ppid: entry.ppid,
    argv: typeof entry.commandLine === 'string' ? parseWindowsCommandLine(entry.commandLine) : [],
    startedAt: typeof entry.startedAt === 'number' ? entry.startedAt : undefined,
  }));
}

function isProcessRecord(value: unknown): value is Record<string, unknown> & ProcessNode {
  if (!isRecord(value)) {
    return false;
  }
  return isNonnegativeInteger(value.pid) && value.pid > 0 && isNonnegativeInteger(value.ppid);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNonnegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

async function queryProcesses(): Promise<string> {
  const executable = path.win32.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const { stdout } = await execFileAsync(executable, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', QUERY], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15000,
    maxBuffer: 16 * 1024 * 1024,
  });
  return stdout;
}
