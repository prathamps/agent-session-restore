import { describe, expect, it } from 'vitest';
import { createProcessTree } from './index';
import { parseWindowsProcesses, WindowsProcessTree } from './windowsProcessTree';

describe('Windows process discovery uses one cached CIM snapshot', () => {
  it('reads parent relationships, creation times and quoted command lines', async () => {
    const tree = new WindowsProcessTree(async () => JSON.stringify([
      { pid: 100, ppid: 1, commandLine: '"C:\\Program Files\\PowerShell\\pwsh.exe"', startedAt: 123 },
      { pid: 200, ppid: 100, commandLine: 'copilot.exe --resume "my session"', startedAt: 456 },
    ]));

    expect(await tree.nodes()).toEqual([{ pid: 100, ppid: 1 }, { pid: 200, ppid: 100 }]);
    expect(tree.argvOf(200)).toEqual(['copilot.exe', '--resume', 'my session']);
    expect(tree.startedAtOf(200)).toBe(456);
    expect(tree.cwdOf()).toBeUndefined();
    expect(tree.argvOf(999)).toEqual([]);
  });

  it('accepts a single process, inaccessible command lines and an empty table', () => {
    expect(parseWindowsProcesses('{"pid":1,"ppid":0,"commandLine":null}')).toEqual([
      { pid: 1, ppid: 0, argv: [], startedAt: undefined },
    ]);
    expect(parseWindowsProcesses('[]')).toEqual([]);
  });

  it('ignores malformed process records', () => {
    expect(parseWindowsProcesses('[null,{},{"pid":-1,"ppid":0},{"pid":2,"ppid":"1"}]')).toEqual([]);
  });

  it('propagates collection failures so a failed poll cannot erase the last good snapshot', async () => {
    const tree = new WindowsProcessTree(async () => { throw new Error('CIM unavailable'); });

    await expect(tree.nodes()).rejects.toThrow('CIM unavailable');
    expect(() => parseWindowsProcesses('not JSON')).toThrow();
  });

  it('selects the CIM adapter on Windows', () => {
    expect(createProcessTree('win32')).toBeInstanceOf(WindowsProcessTree);
  });
});
