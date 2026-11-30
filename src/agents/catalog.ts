import { FlagPolicy } from './commandLine';
import { LatestInDirectorySpec } from './latestInDirectoryProvider';

export const CLAUDE_FLAGS: FlagPolicy = {
  drop: ['-c', '--continue', '--fork-session'],
  dropWithValue: ['-r', '--resume', '--session-id'],
  keepWithValue: [
    '--model',
    '--permission-mode',
    '--add-dir',
    '--settings',
    '--agent',
    '--effort',
    '--mcp-config',
    '--allowedTools',
    '--allowed-tools',
    '--disallowedTools',
    '--disallowed-tools',
    '--append-system-prompt',
    '--system-prompt',
    '--name',
    '-w',
    '--worktree',
  ],
};


export const CODEX: LatestInDirectorySpec = {
  id: 'codex',
  displayName: 'Codex CLI',
  programNames: ['codex'],
  resumeArgs: ['resume', '--last'],
  flags: {
    drop: ['--last', '--all', '--oss', '--search', '--full-auto', '--approve-for-me', '--dangerously-bypass-approvals-and-sandbox'],
    dropWithValue: ['-C', '--cd', '-i', '--image'],
    keepWithValue: ['-m', '--model', '-p', '--profile', '-s', '--sandbox', '-a', '--ask-for-approval', '-c', '--config', '--add-dir'],
  },
};

export const COPILOT: LatestInDirectorySpec = {
  id: 'copilot',
  displayName: 'GitHub Copilot CLI',
  programNames: ['copilot'],
  resumeArgs: ['--continue'],
  flags: {
    drop: ['--continue'],
    dropWithValue: ['-r', '--resume', '--session-id', '-C', '--cd', '-p', '--prompt'],
    keepWithValue: ['--model', '--agent', '--allow-tool', '--deny-tool', '--allow-url', '--deny-url', '--add-dir'],
  },
};

export const GEMINI: LatestInDirectorySpec = {
  id: 'gemini',
  displayName: 'Gemini CLI',
  programNames: ['gemini'],
  resumeArgs: ['--resume', 'latest'],
  flags: {
    drop: ['--list-sessions'],
    dropWithValue: ['-r', '--resume', '--session-id', '--session-file', '--delete-session', '-p', '--prompt', '-i', '--prompt-interactive'],
    keepWithValue: ['-m', '--model', '--approval-mode', '--include-directories', '-e', '--extensions'],
  },
};

export const OPENCODE: LatestInDirectorySpec = {
  id: 'opencode',
  displayName: 'OpenCode',
  programNames: ['opencode'],
  resumeArgs: ['--continue'],
  flags: {
    drop: ['-c', '--continue'],
    dropWithValue: ['-s', '--session', '--prompt'],
    keepWithValue: ['-m', '--model', '--agent', '--port', '--hostname'],
  },
};

export const LATEST_IN_DIRECTORY_AGENTS: readonly LatestInDirectorySpec[] = [CODEX, GEMINI, OPENCODE];
