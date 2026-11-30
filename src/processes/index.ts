import { isProcessAlive } from './processAlive';
import { ProcessNode, ProcessTree } from './processTree';
import { ProcfsProcessTree } from './procfsProcessTree';
import { PsProcessTree } from './psProcessTree';
import { WindowsProcessTree } from './windowsProcessTree';

class UnavailableProcessTree implements ProcessTree {
  nodes(): Promise<ProcessNode[]> {
    return Promise.resolve([]);
  }

  argvOf(): string[] {
    return [];
  }

  cwdOf(): undefined {
    return undefined;
  }

  isAlive(pid: number): boolean {
    return isProcessAlive(pid);
  }
}

const TREES_BY_PLATFORM: Partial<Record<NodeJS.Platform, () => ProcessTree>> = {
  linux: () => new ProcfsProcessTree(),
  darwin: () => new PsProcessTree(),
  win32: () => new WindowsProcessTree(),
};

export function createProcessTree(platform: NodeJS.Platform = process.platform): ProcessTree {
  const create = TREES_BY_PLATFORM[platform] ?? (() => new UnavailableProcessTree());
  return create();
}

export type { ProcessInfo, ProcessNode, ProcessTree } from './processTree';
