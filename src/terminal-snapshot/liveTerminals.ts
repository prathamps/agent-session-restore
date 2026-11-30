import * as vscode from 'vscode';
import { LiveTerminal } from './snapshot';

export function restorableTerminals(): vscode.Terminal[] {
  return vscode.window.terminals.filter(isRestorable);
}

export async function describeLiveTerminal(terminal: vscode.Terminal): Promise<LiveTerminal> {
  const options = terminal.creationOptions;
  return {
    name: terminal.name,
    shellPid: await terminal.processId,
    cwd: terminal.shellIntegration?.cwd?.fsPath ?? ('cwd' in options ? initialCwd(options.cwd) : undefined),
  };
}

function initialCwd(cwd: string | vscode.Uri | undefined): string | undefined {
  return typeof cwd === 'string' ? cwd : cwd?.fsPath;
}

function isRestorable(terminal: vscode.Terminal): boolean {
  const options = terminal.creationOptions;
  if ('pty' in options) {
    return false;
  }
  return options.isTransient !== true && options.hideFromUser !== true;
}
