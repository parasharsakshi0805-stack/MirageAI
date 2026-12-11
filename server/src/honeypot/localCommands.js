import {
  changeDir,
  chmodEntry,
  copyEntry,
  isBaitPath,
  listDir,
  makeDir,
  moveEntry,
  readFile,
  removeEntry,
  resolvePath,
  touchFile,
  writeFile,
} from './fakeFs.js';

function tokenize(line) {
  const tokens = [];
  let current = '';
  let quote = null;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else if (ch === '\\' && quote === '"' && i + 1 < line.length) {
        i += 1;
        current += line[i];
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else if (ch === '\\' && i + 1 < line.length) {
      i += 1;
      current += line[i];
    } else {
      current += ch;
    }
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

function parseEchoRedirect(rawLine) {
  let quote = null;
  for (let i = 0; i < rawLine.length; i += 1) {
    const ch = rawLine[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '>') {
      const append = rawLine[i + 1] === '>';
      const left = rawLine.slice(0, i).trim();
      const right = rawLine.slice(i + (append ? 2 : 1)).trim();
      return { left, right, append };
    }
  }
  return null;
}

function stripQuotes(text) {
  const trimmed = text.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function runLocalCommand(rawLine, state) {
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return { handled: true, output: '', baitAccessed: false };
  }

  // If command chains multiple statements or pipes, let the simulator handle it
  if (/[|;&`]|\$\(/.test(trimmed)) {
    return { handled: false };
  }

  // Handle echo with > or >> redirect before general tokenization
  if (/^echo(\s|$)/.test(trimmed)) {
    const redir = parseEchoRedirect(trimmed);
    if (redir) {
      const targetTokens = tokenize(redir.right);
      if (targetTokens.length !== 1) {
        return {
          handled: true,
          output: 'bash: syntax error near unexpected token',
          baitAccessed: false,
        };
      }
      const echoBody = redir.left.replace(/^echo\s*/, '');
      const text = stripQuotes(echoBody);
      const res = writeFile(state.fs, state.cwd, state.homeDir, targetTokens[0], text, {
        append: redir.append,
        owner: state.username,
      });
      const absTarget = resolvePath(state.cwd, targetTokens[0], state.homeDir);
      return {
        handled: true,
        output: res.output,
        baitAccessed: isBaitPath(absTarget),
      };
    }

    const args = tokenize(trimmed.slice(4));
    return {
      handled: true,
      output: args.join(' '),
      baitAccessed: false,
    };
  }

  // Reject other shell redirects to model unless handled above
  if (/[<>]/.test(trimmed)) {
    return { handled: false };
  }

  const tokens = tokenize(trimmed);
  if (tokens.length === 0) {
    return { handled: true, output: '', baitAccessed: false };
  }

  const cmd = tokens[0];
  const args = tokens.slice(1);

  switch (cmd) {
    case 'pwd': {
      return { handled: true, output: state.cwd, baitAccessed: false };
    }

    case 'cd': {
      const target = args[0] || '~';
      const res = changeDir(state.fs, state.cwd, state.homeDir, target);
      state.cwd = res.cwd;
      return { handled: true, output: res.output, baitAccessed: false };
    }

    case 'ls': {
      let long = false;
      let all = false;
      const paths = [];

      for (const arg of args) {
        if (arg.startsWith('-') && arg.length > 1) {
          if (arg.includes('l')) long = true;
          if (arg.includes('a')) all = true;
        } else {
          paths.push(arg);
        }
      }

      if (paths.length === 0) {
        const res = listDir(state.fs, state.cwd, state.homeDir, '.', { long, all });
        return { handled: true, output: res.output, baitAccessed: res.baitAccessed };
      }

      const outputs = [];
      let baitAccessed = false;
      for (const p of paths) {
        const res = listDir(state.fs, state.cwd, state.homeDir, p, { long, all });
        if (res.baitAccessed) baitAccessed = true;
        outputs.push(paths.length > 1 ? `${p}:\n${res.output}` : res.output);
      }
      return { handled: true, output: outputs.join('\n'), baitAccessed };
    }

    case 'cat': {
      if (args.length === 0) {
        return { handled: true, output: 'cat: missing file operand', baitAccessed: false };
      }
      const outputs = [];
      let baitAccessed = false;
      for (const arg of args) {
        if (arg.startsWith('-')) continue;
        const res = readFile(state.fs, state.cwd, state.homeDir, arg);
        if (res.baitAccessed) baitAccessed = true;
        outputs.push(res.output);
      }
      return { handled: true, output: outputs.join('\n'), baitAccessed };
    }

    case 'whoami': {
      return { handled: true, output: state.username, baitAccessed: false };
    }

    case 'id': {
      if (state.username === 'root') {
        return {
          handled: true,
          output: 'uid=0(root) gid=0(root) groups=0(root)',
          baitAccessed: false,
        };
      }
      if (state.username === 'deploy') {
        return {
          handled: true,
          output: 'uid=1000(deploy) gid=1000(deploy) groups=1000(deploy),27(sudo)',
          baitAccessed: false,
        };
      }
      return {
        handled: true,
        output: `uid=1001(${state.username}) gid=1001(${state.username}) groups=1001(${state.username})`,
        baitAccessed: false,
      };
    }

    case 'hostname': {
      return { handled: true, output: 'prod-db-02', baitAccessed: false };
    }

    case 'uname': {
      const flag = args[0] || '';
      if (flag === '-a') {
        return {
          handled: true,
          output:
            'Linux prod-db-02 5.15.0-107-generic #117-Ubuntu SMP Fri Apr 26 12:26:49 UTC 2024 x86_64 x86_64 x86_64 GNU/Linux',
          baitAccessed: false,
        };
      }
      if (flag === '-r') {
        return { handled: true, output: '5.15.0-107-generic', baitAccessed: false };
      }
      return { handled: true, output: 'Linux', baitAccessed: false };
    }

    case 'clear': {
      return { handled: true, output: '', clear: true, baitAccessed: false };
    }

    case 'history': {
      if (args.includes('-c')) {
        state.history = [];
        return { handled: true, output: '', baitAccessed: false };
      }
      const lines = state.history.map((entry, idx) => `${String(idx + 1).padStart(5, ' ')}  ${entry}`);
      return { handled: true, output: lines.join('\n'), baitAccessed: false };
    }

    case 'exit':
    case 'logout': {
      return { handled: true, output: 'logout', exit: true, baitAccessed: false };
    }

    case 'mkdir': {
      let recursive = false;
      const targets = [];
      for (const arg of args) {
        if (arg === '-p' || arg === '--parents') {
          recursive = true;
        } else if (!arg.startsWith('-')) {
          targets.push(arg);
        }
      }
      if (targets.length === 0) {
        return { handled: true, output: 'mkdir: missing operand', baitAccessed: false };
      }
      const outputs = [];
      for (const t of targets) {
        const res = makeDir(state.fs, state.cwd, state.homeDir, t, recursive, state.username);
        if (res.output) outputs.push(res.output);
      }
      return { handled: true, output: outputs.join('\n'), baitAccessed: false };
    }

    case 'touch': {
      const targets = args.filter((a) => !a.startsWith('-'));
      if (targets.length === 0) {
        return { handled: true, output: 'touch: missing file operand', baitAccessed: false };
      }
      const outputs = [];
      for (const t of targets) {
        const res = touchFile(state.fs, state.cwd, state.homeDir, t, state.username);
        if (res.output) outputs.push(res.output);
      }
      return { handled: true, output: outputs.join('\n'), baitAccessed: false };
    }

    case 'rm': {
      let recursive = false;
      let force = false;
      const targets = [];
      for (const arg of args) {
        if (arg.startsWith('-') && arg.length > 1) {
          if (arg.includes('r') || arg.includes('R')) recursive = true;
          if (arg.includes('f')) force = true;
        } else {
          targets.push(arg);
        }
      }
      if (targets.length === 0) {
        return { handled: true, output: 'rm: missing operand', baitAccessed: false };
      }
      const outputs = [];
      for (const t of targets) {
        const res = removeEntry(state.fs, state.cwd, state.homeDir, t, { recursive, force });
        if (res.output) outputs.push(res.output);
      }
      return { handled: true, output: outputs.join('\n'), baitAccessed: false };
    }

    case 'mv': {
      const paths = args.filter((a) => !a.startsWith('-'));
      if (paths.length < 2) {
        return { handled: true, output: 'mv: missing file operand', baitAccessed: false };
      }
      const res = moveEntry(state.fs, state.cwd, state.homeDir, paths[0], paths[1]);
      return { handled: true, output: res.output, baitAccessed: false };
    }

    case 'cp': {
      let recursive = false;
      const paths = [];
      for (const arg of args) {
        if (arg === '-r' || arg === '-R' || arg === '-a') {
          recursive = true;
        } else if (!arg.startsWith('-')) {
          paths.push(arg);
        }
      }
      if (paths.length < 2) {
        return { handled: true, output: 'cp: missing file operand', baitAccessed: false };
      }
      const res = copyEntry(state.fs, state.cwd, state.homeDir, paths[0], paths[1], recursive);
      return { handled: true, output: res.output, baitAccessed: false };
    }

    case 'chmod': {
      const positional = [];
      for (const arg of args) {
        if (arg === '+x' || arg === 'a+x' || arg === 'u+x' || !arg.startsWith('-')) {
          positional.push(arg);
        }
      }
      if (positional.length < 2) {
        return { handled: true, output: 'chmod: missing operand', baitAccessed: false };
      }
      const modeArg = positional[0];
      const outputs = [];
      for (const target of positional.slice(1)) {
        const res = chmodEntry(state.fs, state.cwd, state.homeDir, modeArg, target);
        if (res.output) outputs.push(res.output);
      }
      return { handled: true, output: outputs.join('\n'), baitAccessed: false };
    }

    default:
      return { handled: false };
  }
}
