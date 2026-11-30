interface ArgumentState {
  index: number;
  value: string;
  quoted: boolean;
}

export function parseWindowsCommandLine(commandLine: string): string[] {
  const argv: string[] = [];
  let index = 0;
  while (index < commandLine.length) {
    if (/\s/.test(commandLine[index] ?? '')) {
      index++;
      continue;
    }
    const argument = readArgument(commandLine, index);
    argv.push(argument.value);
    index = argument.index;
  }
  return argv;
}

function readArgument(commandLine: string, index: number): ArgumentState {
  const state: ArgumentState = { index, value: '', quoted: false };
  while (insideArgument(commandLine, state)) {
    consumeCharacter(commandLine, state);
  }
  return state;
}

function insideArgument(commandLine: string, state: ArgumentState): boolean {
  return state.index < commandLine.length && (state.quoted || !/\s/.test(commandLine[state.index] ?? ''));
}

function consumeCharacter(commandLine: string, state: ArgumentState): void {
  const character = commandLine[state.index];
  if (character === '\\') {
    consumeBackslashes(commandLine, state);
  } else if (character === '"') {
    consumeQuote(commandLine, state);
  } else {
    state.value += character;
    state.index++;
  }
}

function consumeBackslashes(commandLine: string, state: ArgumentState): void {
  const start = state.index;
  while (commandLine[state.index] === '\\') {
    state.index++;
  }
  const count = state.index - start;
  if (commandLine[state.index] !== '"') {
    state.value += '\\'.repeat(count);
    return;
  }
  state.value += '\\'.repeat(Math.floor(count / 2));
  if (count % 2 === 1) {
    state.value += '"';
    state.index++;
  } else {
    consumeQuote(commandLine, state);
  }
}

function consumeQuote(commandLine: string, state: ArgumentState): void {
  if (state.quoted && commandLine[state.index + 1] === '"') {
    state.value += '"';
    state.index += 2;
  } else {
    state.quoted = !state.quoted;
    state.index++;
  }
}
