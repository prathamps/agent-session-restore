import { describe, expect, it } from 'vitest';
import { parseWindowsCommandLine } from './windowsCommandLine';

describe('Windows command lines preserve the arguments passed to an agent', () => {
  it('reads quoted executable paths and arguments containing spaces', () => {
    expect(parseWindowsCommandLine('"C:\\Program Files\\Copilot\\copilot.exe" --model "my model"')).toEqual([
      'C:\\Program Files\\Copilot\\copilot.exe', '--model', 'my model',
    ]);
  });

  it('keeps empty arguments, tabs and quoted sections within an argument', () => {
    expect(parseWindowsCommandLine(' \ttool.exe "" --name="my session"\t--verbose ')).toEqual([
      'tool.exe', '', '--name=my session', '--verbose',
    ]);
  });

  it('preserves ordinary backslashes and decodes escaped quotes and trailing backslashes', () => {
    expect(parseWindowsCommandLine(String.raw`tool.exe C:\work "say \"hello\"" "C:\work\\"`)).toEqual([
      'tool.exe', 'C:\\work', 'say "hello"', 'C:\\work\\',
    ]);
  });

  it('accepts doubled quotes within a quoted argument and an unmatched final quote', () => {
    expect(parseWindowsCommandLine('tool.exe "a""b" "unfinished')).toEqual(['tool.exe', 'a"b', 'unfinished']);
  });

  it('reads no arguments from empty output', () => {
    expect(parseWindowsCommandLine(' \t')).toEqual([]);
  });
});
