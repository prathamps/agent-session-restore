import { describe, expect, it } from 'vitest';
import { FlagPolicy, launchFlags, programName, rebuildCommand, shellKindFor, withWorkingDirectory } from './commandLine';

const POLICY: FlagPolicy = {
  drop: ['--continue'],
  dropWithValue: ['--resume'],
  keepWithValue: ['--model', '--append-system-prompt'],
};

describe('the flags of the original launch are carried over to the resume command', () => {
  it('carries nothing over when nothing is known about the original launch', () => {
    expect(rebuildCommand('tool', [], POLICY, ['--continue'])).toBe('tool --continue');
  });

  describe('resume commands use the actual terminal shell rather than POSIX quoting on Windows', () => {
    it('changes the directory safely when a revived shell starts somewhere else', () => {
      expect(withWorkingDirectory('run', "C:\\dev's project", 'powershell'))
        .toBe("Set-Location -LiteralPath 'C:\\dev''s project' -ErrorAction Stop; run");
      expect(withWorkingDirectory('run', 'C:\\my project', 'cmd')).toBe('cd /d "C:\\my project" && run');
      expect(withWorkingDirectory('run', '/my project', 'posix')).toBe("cd -- '/my project' && run");
      expect(withWorkingDirectory('run', undefined, 'powershell')).toBe('run');
    });
    it('uses the PowerShell call operator and escapes apostrophes without expanding shell expressions', () => {
      expect(rebuildCommand("C:\\Program Files\\Copilot\\copilot.exe", ['copilot', '--model', "dev's $(whoami)"], POLICY, ['--continue'], 'powershell'))
        .toBe("& 'C:\\Program Files\\Copilot\\copilot.exe' --continue --model 'dev''s $(whoami)'");
    });

    it('quotes cmd.exe arguments and refuses values that could expand environment variables', () => {
      expect(rebuildCommand('C:\\Program Files\\copilot.exe', [], POLICY, ['--continue'], 'cmd'))
        .toBe('"C:\\Program Files\\copilot.exe" --continue');
      expect(() => rebuildCommand('copilot', ['copilot', '--model', '%PATH%'], POLICY, [], 'cmd')).toThrow('PowerShell');
      expect(() => rebuildCommand('copilot', ['copilot', '--model', '!value!'], POLICY, [], 'cmd')).toThrow('PowerShell');
    });

    it('selects PowerShell, cmd.exe and Git Bash by their executable rather than by platform alone', () => {
      expect(shellKindFor('C:\\Program Files\\PowerShell\\7\\pwsh.exe', 'win32')).toBe('powershell');
      expect(shellKindFor('C:\\Windows\\System32\\cmd.exe', 'win32')).toBe('cmd');
      expect(shellKindFor('C:\\Program Files\\Git\\bin\\bash.exe', 'win32')).toBe('posix');
      expect(shellKindFor('/bin/zsh', 'darwin')).toBe('posix');
    });
  });

  it('keeps boolean flags and flags that take a value', () => {
    expect(launchFlags(['tool', '--verbose', '--model', 'big'], POLICY)).toEqual(['--verbose', '--model', 'big']);
  });

  it('keeps a value given in --flag=value form as one token', () => {
    expect(launchFlags(['tool', '--model=big'], POLICY)).toEqual(['--model=big']);
  });

  it('drops flags that would select a different session, together with their value', () => {
    expect(launchFlags(['tool', '--resume', 'old', '--continue', '--verbose'], POLICY)).toEqual(['--verbose']);
  });

  it('drops a session flag that was given without a value', () => {
    expect(launchFlags(['tool', '--resume', '--verbose'], POLICY)).toEqual(['--verbose']);
  });

  it('does not replay the initial prompt typed on the original command line', () => {
    expect(launchFlags(['tool', 'fix the failing build', '--model', 'big'], POLICY)).toEqual(['--model', 'big']);
  });

  it('ignores the runtime and script path when the tool was started through node', () => {
    expect(launchFlags(['/usr/bin/node', '/opt/tool/cli.js', '--verbose'], POLICY)).toEqual(['--verbose']);
  });

  it('places the resume arguments right after the executable and quotes values the shell would split', () => {
    const argv = ['tool', '--append-system-prompt', 'be terse; always'];

    expect(rebuildCommand('/opt/bin/tool', argv, POLICY, ['--resume', 'abc'])).toBe(
      "/opt/bin/tool --resume abc --append-system-prompt 'be terse; always'",
    );
  });
});

describe('the program a process runs is read from its command line', () => {
  it('reads the program from a native binary path', () => {
    expect(programName(['/home/dev/.local/bin/codex', '--full-auto'])).toBe('codex');
  });

  it('reads the script name, without extension, when started through a runtime', () => {
    expect(programName(['node', '/opt/gemini/dist/gemini.js'])).toBe('gemini');
  });

  it('reads nothing from an empty command line', () => {
    expect(programName([])).toBeUndefined();
  });

  it('recognises native Windows executables and node.exe script launches', () => {
    expect(programName(['C:\\Program Files\\Copilot\\Copilot.EXE', '--continue'])).toBe('copilot');
    expect(programName(['C:\\node\\node.exe', 'C:\\tools\\copilot.js'])).toBe('copilot');
    expect(launchFlags(['C:\\node\\node.exe', 'C:\\tools\\copilot.js', '--model', 'big'], POLICY)).toEqual(['--model', 'big']);
  });
});
