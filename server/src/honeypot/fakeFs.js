const NOW_MTIME = 'Nov 30 09:14';

function dirNode(children = {}, opts = {}) {
  return {
    type: 'dir',
    mode: opts.mode || 'drwxr-xr-x',
    owner: opts.owner || 'root',
    group: opts.group || 'root',
    size: 4096,
    mtime: opts.mtime || NOW_MTIME,
    children,
  };
}

function fileNode(content, opts = {}) {
  const text = content || '';
  return {
    type: 'file',
    mode: opts.mode || '-rw-r--r--',
    owner: opts.owner || 'root',
    group: opts.group || 'root',
    size: opts.size ?? Buffer.byteLength(text, 'utf8'),
    mtime: opts.mtime || NOW_MTIME,
    content: text,
    binary: Boolean(opts.binary),
    bait: Boolean(opts.bait),
  };
}

const PASSWD_CONTENT = [
  'root:x:0:0:root:/root:/bin/bash',
  'daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin',
  'bin:x:2:2:bin:/bin:/usr/sbin/nologin',
  'sys:x:3:3:sys:/dev:/usr/sbin/nologin',
  'sync:x:4:65534:sync:/bin:/bin/sync',
  'games:x:5:60:games:/usr/games:/usr/sbin/nologin',
  'man:x:6:12:man:/var/cache/man:/usr/sbin/nologin',
  'www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin',
  'backup:x:34:34:backup:/var/backups:/usr/sbin/nologin',
  'sshd:x:108:65534::/run/sshd:/usr/sbin/nologin',
  'postgres:x:114:120:PostgreSQL administrator,,,:/var/lib/postgresql:/bin/bash',
  'deploy:x:1000:1000:Deploy Service,,,:/home/deploy:/bin/bash',
  '',
].join('\n');

const OS_RELEASE_CONTENT = [
  'PRETTY_NAME="Ubuntu 22.04.4 LTS"',
  'NAME="Ubuntu"',
  'VERSION_ID="22.04"',
  'VERSION="22.04.4 LTS (Jammy Jellyfish)"',
  'VERSION_CODENAME=jammy',
  'ID=ubuntu',
  'ID_LIKE=debian',
  'HOME_URL="https://www.ubuntu.com/"',
  'SUPPORT_URL="https://help.ubuntu.com/"',
  'BUG_REPORT_URL="https://bugs.launchpad.net/ubuntu/"',
  '',
].join('\n');

const HOSTS_CONTENT = [
  '127.0.0.1 localhost',
  '127.0.1.1 prod-db-02',
  '10.20.14.10 prod-app-01',
  '10.20.14.12 prod-db-02',
  '',
].join('\n');

const DEPLOY_HISTORY = [
  'sudo systemctl status postgresql',
  'psql -U postgres -l',
  'ls -la /opt/backups',
  'df -h',
  'tail -n 30 /var/log/auth.log',
  'cat /home/deploy/notes.txt',
  '',
].join('\n');

const NOTES_CONTENT = [
  'prod-db-02 operations notes',
  '---------------------------',
  '- Nightly pg_dump runs at 02:00 UTC to /opt/backups/',
  '- Keep PostgreSQL 14 WAL archiving enabled on /var/lib/postgresql/14/main',
  '- Verify standby replication lag before weekend maintenance window',
  '- Rotate service SSH keys in /home/deploy/.ssh prior to Q1 audit',
  '',
].join('\n');

const AUTH_LOG_CONTENT = [
  'Nov 30 06:12:04 prod-db-02 sshd[1422]: Accepted publickey for deploy from 10.20.14.10 port 51204 ssh2: ED25519 SHA256:9fK3x8vL1pQ2mN7rT4wY6zB0cE5hJ2aD8sF4gH1kL3m',
  'Nov 30 06:12:04 prod-db-02 systemd-logind[812]: New session 418 of user deploy.',
  'Nov 30 06:14:19 prod-db-02 sudo:   deploy : TTY=pts/0 ; PWD=/home/deploy ; USER=root ; COMMAND=/usr/bin/systemctl status postgresql',
  'Nov 30 06:18:45 prod-db-02 CRON[1509]: pam_unix(cron:session): session opened for user postgres(uid=114) by (uid=0)',
  '',
].join('\n');

const INDEX_HTML_CONTENT = [
  '<!DOCTYPE html>',
  '<html>',
  '<head><title>prod-db-02 internal status</title></head>',
  '<body>',
  '<h1>prod-db-02</h1>',
  '<p>Internal database status endpoint.</p>',
  '</body>',
  '</html>',
  '',
].join('\n');

export function createInitialFs(username = 'root') {
  const homeChildren = {
    deploy: dirNode(
      {
        '.bash_history': fileNode(DEPLOY_HISTORY, {
          mode: '-rw-------',
          owner: 'deploy',
          group: 'deploy',
          mtime: 'Nov 30 06:15',
        }),
        'notes.txt': fileNode(NOTES_CONTENT, {
          mode: '-rw-r--r--',
          owner: 'deploy',
          group: 'deploy',
          mtime: 'Nov 29 18:40',
          bait: true,
        }),
      },
      { owner: 'deploy', group: 'deploy', mtime: 'Nov 30 06:15' }
    ),
  };

  if (username && username !== 'root' && username !== 'deploy') {
    homeChildren[username] = dirNode(
      {},
      { owner: username, group: username, mtime: NOW_MTIME }
    );
  }

  return dirNode({
    etc: dirNode({
      passwd: fileNode(PASSWD_CONTENT, { mtime: 'Oct 14 11:02' }),
      hostname: fileNode('prod-db-02\n', { mtime: 'Oct 14 11:00' }),
      'os-release': fileNode(OS_RELEASE_CONTENT, { mtime: 'Aug 08 14:22' }),
      hosts: fileNode(HOSTS_CONTENT, { mtime: 'Oct 14 11:05' }),
    }),
    home: dirNode(homeChildren),
    root: dirNode({}, { mode: 'drwx------', mtime: 'Nov 28 10:11' }),
    tmp: dirNode({}, { mode: 'drwxrwxrwt', mtime: 'Nov 30 08:00' }),
    opt: dirNode({
      backups: dirNode(
        {
          'db_dump_2026-11-30.sql.gz': fileNode('', {
            mode: '-rw-r-----',
            owner: 'postgres',
            group: 'postgres',
            size: 48291044,
            mtime: 'Nov 30 02:04',
            binary: true,
            bait: true,
          }),
        },
        { owner: 'postgres', group: 'postgres', mtime: 'Nov 30 02:04' }
      ),
    }),
    var: dirNode({
      log: dirNode({
        'auth.log': fileNode(AUTH_LOG_CONTENT, {
          mode: '-rw-r-----',
          owner: 'syslog',
          group: 'adm',
          mtime: 'Nov 30 06:18',
        }),
      }),
      www: dirNode({
        html: dirNode({
          'index.html': fileNode(INDEX_HTML_CONTENT, {
            owner: 'www-data',
            group: 'www-data',
            mtime: 'Oct 18 16:30',
          }),
        }),
      }),
    }),
  });
}

export function getHomeDir(username) {
  return username === 'root' ? '/root' : `/home/${username}`;
}

export function formatPromptCwd(cwd, homeDir) {
  if (cwd === homeDir) return '~';
  if (homeDir !== '/' && cwd.startsWith(`${homeDir}/`)) {
    return `~${cwd.slice(homeDir.length)}`;
  }
  return cwd;
}

export function resolvePath(cwd, inputPath, homeDir = '/root') {
  if (!inputPath || inputPath === '.') return cwd || '/';

  let raw = inputPath;
  if (raw === '~') {
    raw = homeDir;
  } else if (raw.startsWith('~/')) {
    raw = `${homeDir}/${raw.slice(2)}`;
  } else if (!raw.startsWith('/')) {
    raw = cwd === '/' ? `/${raw}` : `${cwd}/${raw}`;
  }

  const parts = raw.split('/');
  const stack = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return '/' + stack.join('/');
}

export function getNode(fs, absPath) {
  if (absPath === '/') {
    return { node: fs, parent: null, name: '/' };
  }
  const parts = absPath.split('/').filter(Boolean);
  let curr = fs;
  let parent = null;
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (!curr || curr.type !== 'dir' || !curr.children || !Object.hasOwn(curr.children, part)) {
      return null;
    }
    parent = curr;
    curr = curr.children[part];
  }
  return { node: curr, parent, name: parts[parts.length - 1] };
}

export function isBaitPath(absPath) {
  if (!absPath) return false;
  return (
    absPath === '/home/deploy/notes.txt' ||
    absPath === '/opt/backups' ||
    absPath.startsWith('/opt/backups/')
  );
}

export function commandReferencesBait(command, cwd, homeDir) {
  if (!command) return false;
  const parts = command.split(/\s+/);
  for (const part of parts) {
    const cleaned = part.replace(/^['"]|['"]$/g, '');
    if (!cleaned) continue;
    const abs = resolvePath(cwd, cleaned, homeDir);
    if (isBaitPath(abs)) return true;
  }
  return command.includes('/home/deploy/notes.txt') || command.includes('/opt/backups');
}

function splitParentAndName(absPath) {
  if (absPath === '/') return { parentPath: '/', name: '' };
  const idx = absPath.lastIndexOf('/');
  const parentPath = idx === 0 ? '/' : absPath.slice(0, idx);
  const name = absPath.slice(idx + 1);
  return { parentPath, name };
}

function formatLongLine(name, node) {
  const links = node.type === 'dir' ? 2 + Object.keys(node.children || {}).length : 1;
  const sizeStr = String(node.size ?? 4096).padStart(8, ' ');
  return `${node.mode} ${String(links).padStart(2, ' ')} ${node.owner.padEnd(8, ' ')} ${node.group.padEnd(8, ' ')} ${sizeStr} ${node.mtime} ${name}`;
}

export function listDir(fs, cwd, homeDir, targetPath, { long = false, all = false } = {}) {
  const absPath = resolvePath(cwd, targetPath || '.', homeDir);
  const entry = getNode(fs, absPath);
  if (!entry) {
    return {
      output: `ls: cannot access '${targetPath || '.'}': No such file or directory`,
      exitCode: 2,
      baitAccessed: isBaitPath(absPath),
    };
  }

  const baitAccessed = isBaitPath(absPath);

  if (entry.node.type === 'file') {
    const output = long ? formatLongLine(targetPath || entry.name, entry.node) : targetPath || entry.name;
    return { output, exitCode: 0, baitAccessed };
  }

  const children = entry.node.children || {};
  let names = Object.keys(children).sort();
  if (!all) {
    names = names.filter((n) => !n.startsWith('.'));
  }

  if (long) {
    const lines = [];
    if (all) {
      lines.push(formatLongLine('.', entry.node));
      const { parentPath } = splitParentAndName(absPath);
      const parentEntry = getNode(fs, parentPath);
      lines.push(formatLongLine('..', parentEntry ? parentEntry.node : entry.node));
    }
    for (const name of names) {
      lines.push(formatLongLine(name, children[name]));
    }
    return {
      output: `total ${lines.length * 4}\n${lines.join('\n')}`.trimEnd(),
      exitCode: 0,
      baitAccessed,
    };
  }

  if (all) {
    names = ['.', '..', ...names];
  }
  return {
    output: names.join('  '),
    exitCode: 0,
    baitAccessed,
  };
}

export function readFile(fs, cwd, homeDir, targetPath) {
  const absPath = resolvePath(cwd, targetPath, homeDir);
  const entry = getNode(fs, absPath);
  const baitAccessed = isBaitPath(absPath);

  if (!entry) {
    return {
      output: `cat: ${targetPath}: No such file or directory`,
      exitCode: 1,
      baitAccessed,
    };
  }
  if (entry.node.type === 'dir') {
    return {
      output: `cat: ${targetPath}: Is a directory`,
      exitCode: 1,
      baitAccessed,
    };
  }
  if (entry.node.binary) {
    return {
      output: `cat: ${targetPath}: cannot display binary file`,
      exitCode: 1,
      baitAccessed: true,
    };
  }
  return {
    output: entry.node.content.replace(/\n$/, ''),
    exitCode: 0,
    baitAccessed: baitAccessed || Boolean(entry.node.bait),
  };
}

export function changeDir(fs, cwd, homeDir, targetPath) {
  const absPath = resolvePath(cwd, targetPath || '~', homeDir);
  const entry = getNode(fs, absPath);
  if (!entry) {
    return {
      cwd,
      output: `bash: cd: ${targetPath}: No such file or directory`,
      exitCode: 1,
    };
  }
  if (entry.node.type !== 'dir') {
    return {
      cwd,
      output: `bash: cd: ${targetPath}: Not a directory`,
      exitCode: 1,
    };
  }
  return { cwd: absPath, output: '', exitCode: 0 };
}

export function makeDir(fs, cwd, homeDir, targetPath, recursive = false, owner = 'root') {
  const absPath = resolvePath(cwd, targetPath, homeDir);
  if (absPath === '/') {
    return { output: `mkdir: cannot create directory '/': File exists`, exitCode: 1 };
  }
  const existing = getNode(fs, absPath);
  if (existing) {
    if (recursive && existing.node.type === 'dir') {
      return { output: '', exitCode: 0 };
    }
    return { output: `mkdir: cannot create directory '${targetPath}': File exists`, exitCode: 1 };
  }

  const parts = absPath.split('/').filter(Boolean);
  let curr = fs;
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    const isLast = i === parts.length - 1;
    if (!Object.hasOwn(curr.children, part)) {
      if (!isLast && !recursive) {
        return {
          output: `mkdir: cannot create directory '${targetPath}': No such file or directory`,
          exitCode: 1,
        };
      }
      curr.children[part] = dirNode({}, { owner, group: owner });
    } else if (curr.children[part].type !== 'dir') {
      return {
        output: `mkdir: cannot create directory '${targetPath}': File exists`,
        exitCode: 1,
      };
    }
    curr = curr.children[part];
  }
  return { output: '', exitCode: 0 };
}

export function touchFile(fs, cwd, homeDir, targetPath, owner = 'root') {
  const absPath = resolvePath(cwd, targetPath, homeDir);
  const existing = getNode(fs, absPath);
  if (existing) {
    existing.node.mtime = NOW_MTIME;
    return { output: '', exitCode: 0 };
  }
  const { parentPath, name } = splitParentAndName(absPath);
  const parent = getNode(fs, parentPath);
  if (!parent || parent.node.type !== 'dir') {
    return {
      output: `touch: cannot touch '${targetPath}': No such file or directory`,
      exitCode: 1,
    };
  }
  parent.node.children[name] = fileNode('', { owner, group: owner });
  return { output: '', exitCode: 0 };
}

export function removeEntry(fs, cwd, homeDir, targetPath, { recursive = false, force = false } = {}) {
  const absPath = resolvePath(cwd, targetPath, homeDir);
  if (absPath === '/') {
    return { output: `rm: it is dangerous to operate recursively on '/'`, exitCode: 1 };
  }
  const entry = getNode(fs, absPath);
  if (!entry) {
    if (force) return { output: '', exitCode: 0 };
    return { output: `rm: cannot remove '${targetPath}': No such file or directory`, exitCode: 1 };
  }
  if (entry.node.type === 'dir' && !recursive) {
    return { output: `rm: cannot remove '${targetPath}': Is a directory`, exitCode: 1 };
  }
  delete entry.parent.children[entry.name];
  return { output: '', exitCode: 0 };
}

function cloneNode(node) {
  return JSON.parse(JSON.stringify(node));
}

export function moveEntry(fs, cwd, homeDir, srcPath, dstPath) {
  const absSrc = resolvePath(cwd, srcPath, homeDir);
  const absDst = resolvePath(cwd, dstPath, homeDir);
  if (absSrc === '/') {
    return { output: `mv: cannot move '/'`, exitCode: 1 };
  }
  const srcEntry = getNode(fs, absSrc);
  if (!srcEntry) {
    return { output: `mv: cannot stat '${srcPath}': No such file or directory`, exitCode: 1 };
  }

  const dstEntry = getNode(fs, absDst);
  if (dstEntry && dstEntry.node.type === 'dir') {
    dstEntry.node.children[srcEntry.name] = srcEntry.node;
    delete srcEntry.parent.children[srcEntry.name];
    return { output: '', exitCode: 0 };
  }

  const { parentPath, name } = splitParentAndName(absDst);
  const dstParent = getNode(fs, parentPath);
  if (!dstParent || dstParent.node.type !== 'dir') {
    return {
      output: `mv: cannot move '${srcPath}' to '${dstPath}': No such file or directory`,
      exitCode: 1,
    };
  }
  dstParent.node.children[name] = srcEntry.node;
  delete srcEntry.parent.children[srcEntry.name];
  return { output: '', exitCode: 0 };
}

export function copyEntry(fs, cwd, homeDir, srcPath, dstPath, recursive = false) {
  const absSrc = resolvePath(cwd, srcPath, homeDir);
  const absDst = resolvePath(cwd, dstPath, homeDir);
  const srcEntry = getNode(fs, absSrc);
  if (!srcEntry) {
    return { output: `cp: cannot stat '${srcPath}': No such file or directory`, exitCode: 1 };
  }
  if (srcEntry.node.type === 'dir' && !recursive) {
    return { output: `cp: -r not specified; omitting directory '${srcPath}'`, exitCode: 1 };
  }

  const dstEntry = getNode(fs, absDst);
  if (dstEntry && dstEntry.node.type === 'dir') {
    dstEntry.node.children[srcEntry.name] = cloneNode(srcEntry.node);
    return { output: '', exitCode: 0 };
  }

  const { parentPath, name } = splitParentAndName(absDst);
  const dstParent = getNode(fs, parentPath);
  if (!dstParent || dstParent.node.type !== 'dir') {
    return {
      output: `cp: cannot create regular file '${dstPath}': No such file or directory`,
      exitCode: 1,
    };
  }
  dstParent.node.children[name] = cloneNode(srcEntry.node);
  return { output: '', exitCode: 0 };
}

export function writeFile(fs, cwd, homeDir, targetPath, content, { append = false, owner = 'root' } = {}) {
  const absPath = resolvePath(cwd, targetPath, homeDir);
  const existing = getNode(fs, absPath);
  const text = content.endsWith('\n') ? content : `${content}\n`;

  if (existing) {
    if (existing.node.type === 'dir') {
      return { output: `bash: ${targetPath}: Is a directory`, exitCode: 1 };
    }
    const nextContent = append ? `${existing.node.content}${text}` : text;
    existing.node.content = nextContent;
    existing.node.size = Buffer.byteLength(nextContent, 'utf8');
    existing.node.binary = false;
    existing.node.mtime = NOW_MTIME;
    return { output: '', exitCode: 0 };
  }

  const { parentPath, name } = splitParentAndName(absPath);
  const parent = getNode(fs, parentPath);
  if (!parent || parent.node.type !== 'dir') {
    return { output: `bash: ${targetPath}: No such file or directory`, exitCode: 1 };
  }
  parent.node.children[name] = fileNode(text, { owner, group: owner });
  return { output: '', exitCode: 0 };
}

function octalTriadToRwx(digit) {
  const n = Number.parseInt(digit, 10);
  if (Number.isNaN(n) || n < 0 || n > 7) return null;
  return `${n & 4 ? 'r' : '-'}${n & 2 ? 'w' : '-'}${n & 1 ? 'x' : '-'}`;
}

export function chmodEntry(fs, cwd, homeDir, modeArg, targetPath) {
  const absPath = resolvePath(cwd, targetPath, homeDir);
  const entry = getNode(fs, absPath);
  if (!entry) {
    return {
      output: `chmod: cannot access '${targetPath}': No such file or directory`,
      exitCode: 1,
    };
  }
  const typePrefix = entry.node.type === 'dir' ? 'd' : '-';
  if (/^[0-7]{3}$/.test(modeArg)) {
    const rwx = modeArg.split('').map(octalTriadToRwx).join('');
    entry.node.mode = `${typePrefix}${rwx}`;
    return { output: '', exitCode: 0 };
  }
  if (modeArg === '+x' || modeArg === 'a+x' || modeArg === 'u+x') {
    const chars = entry.node.mode.split('');
    if (modeArg === 'u+x') {
      chars[3] = 'x';
    } else {
      chars[3] = 'x';
      chars[6] = 'x';
      chars[9] = 'x';
    }
    entry.node.mode = chars.join('');
    return { output: '', exitCode: 0 };
  }
  return { output: '', exitCode: 0 };
}

export function getDirEntryNames(fs, absPath) {
  const entry = getNode(fs, absPath);
  if (!entry || entry.node.type !== 'dir' || !entry.node.children) {
    return [];
  }
  return Object.keys(entry.node.children).sort();
}
