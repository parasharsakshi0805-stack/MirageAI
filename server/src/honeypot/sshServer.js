import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import ssh2 from 'ssh2';
import { Session } from '../models/Session.js';
import { Event } from '../models/Event.js';
import {
  commandReferencesBait,
  createInitialFs,
  formatPromptCwd,
  getDirEntryNames,
  getHomeDir,
} from './fakeFs.js';
import { runLocalCommand } from './localCommands.js';
import { LIMITS, canAcceptSession, registerSession, unregisterSession } from './limits.js';

const { Server, utils } = ssh2;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const KEYS_DIR = path.resolve(__dirname, '../../.keys');
const HOST_KEY_PATH = path.join(KEYS_DIR, 'host_ed25519.key');

function loadOrCreateHostKey() {
  if (fs.existsSync(HOST_KEY_PATH)) {
    return fs.readFileSync(HOST_KEY_PATH, 'utf8');
  }
  fs.mkdirSync(KEYS_DIR, { recursive: true });
  const { private: privateKey } = utils.generateKeyPairSync('ed25519');
  fs.writeFileSync(HOST_KEY_PATH, privateKey, { mode: 0o600 });
  return privateKey;
}

function normalizeIp(rawIp) {
  if (!rawIp) return '127.0.0.1';
  if (rawIp.startsWith('::ffff:')) return rawIp.slice(7);
  if (rawIp === '::1') return '127.0.0.1';
  return rawIp;
}

function buildBanner(srcIp) {
  const nowStr = new Date().toUTCString().replace('GMT', 'UTC');
  return [
    'Welcome to Ubuntu 22.04.4 LTS (GNU/Linux 5.15.0-107-generic x86_64)',
    '',
    ' * Documentation:  https://help.ubuntu.com',
    ' * Management:     https://landscape.canonical.com',
    ' * Support:        https://ubuntu.com/pro',
    '',
    `Last login: ${nowStr} from ${srcIp}`,
    '',
  ].join('\r\n');
}

function toCrlf(text) {
  return text.replace(/\r?\n/g, '\r\n');
}

function randomDelay(minMs = 120, maxMs = 450) {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function startSshServer(port, services = {}) {
  const {
    simulateCommand = async ({ command }) => `bash: ${command.trim().split(/\s+/)[0] || command}: command not found`,
    extractIocs = () => [],
    classifyCommand = null,
    profileSession = null,
    emitter = null,
  } = services;

  const hostKey = loadOrCreateHostKey();

  const server = new Server(
    {
      hostKeys: [hostKey],
      ident: 'OpenSSH_8.9p1 Ubuntu-3ubuntu0.6',
    },
    (client, info) => {
      const srcIp = normalizeIp(info?.ip);
      const srcPort = info?.port || 0;
      const clientVersion = info?.header?.identRaw || '';

      const gate = canAcceptSession(srcIp);
      if (!gate.allowed) {
        client.end();
        return;
      }

      const sessionId = crypto.randomUUID();
      registerSession(sessionId, srcIp);

      const state = {
        sessionId,
        srcIp,
        srcPort,
        clientVersion,
        username: 'root',
        cwd: '/root',
        homeDir: '/root',
        fs: null,
        history: [],
        recentCommands: [],
        passwordAttempts: 0,
        commandCount: 0,
        seq: 0,
        ended: false,
        sessionCreated: null,
        activeStreams: new Set(),
        pendingClassifications: new Set(),
      };

      const trackClassification = (promise) => {
        state.pendingClassifications.add(promise);
        promise.finally(() => {
          state.pendingClassifications.delete(promise);
        });
      };

      const nextSeq = () => {
        state.seq += 1;
        return state.seq;
      };

      state.sessionCreated = Session.create({
        sessionId,
        srcIp,
        srcPort,
        clientVersion,
        username: '',
        startedAt: new Date(),
        status: 'active',
        commandCount: 0,
        maxSeverity: 1,
        techniques: [],
      })
        .then((doc) => {
          emitter?.emitSessionStart(doc.toObject());
          return doc;
        })
        .catch((err) => {
          console.error('Failed to create session:', err.message);
          return null;
        });

      const sessionTimeout = setTimeout(() => {
        for (const stream of state.activeStreams) {
          try {
            stream.write('\r\nSession timed out.\r\n');
            stream.exit(0);
            stream.end();
          } catch {
            // ignore stream close errors
          }
        }
        client.end();
      }, LIMITS.MAX_SESSION_MS);

      async function finalizeSession() {
        if (state.ended) return;
        state.ended = true;
        clearTimeout(sessionTimeout);
        unregisterSession(sessionId);

        try {
          const seq = nextSeq();
          await state.sessionCreated;
          const disconnectEvent = await Event.create({
            sessionId,
            seq,
            ts: new Date(),
            type: 'disconnect',
            command: '',
            output: '',
          });
          emitter?.emitEventNew(disconnectEvent.toObject());

          const updated = await Session.findOneAndUpdate(
            { sessionId },
            {
              $set: {
                status: 'ended',
                endedAt: new Date(),
                fsState: state.fs,
              },
            },
            { new: true }
          );

          if (updated) {
            emitter?.emitSessionEnd(updated.toObject());
            if (profileSession && state.commandCount > 0) {
              Promise.allSettled([...state.pendingClassifications])
                .then(() => profileSession(sessionId))
                .catch((err) => {
                  console.error('Profiler error:', err.message);
                });
            }
          }
        } catch (err) {
          console.error('Error finalizing session:', err.message);
        }
      }

      async function recordAuthEvent(username, password, accepted, attemptNumber) {
        try {
          const seq = nextSeq();
          await state.sessionCreated;
          const ev = await Event.create({
            sessionId,
            seq,
            ts: new Date(),
            type: 'auth',
            command: `${username}:${accepted ? 'accepted' : 'rejected'}`,
            output: accepted ? 'Accepted password' : 'Failed password',
            credentials: { username, password },
          });
          const plain = ev.toObject();
          emitter?.emitEventNew(plain);

          if (!accepted && attemptNumber >= 1 && classifyCommand) {
            trackClassification(
              classifyCommand({
                sessionId,
                eventId: ev._id,
                seq,
                command: `failed ssh login for ${username}`,
                output: 'Failed password',
                isAuthFailure: true,
                attemptNumber,
                baitAccessed: false,
              }).catch((err) => console.error('Auth classify error:', err.message))
            );
          }
        } catch (err) {
          console.error('Failed to record auth event:', err.message);
        }
      }

      async function handleCommandLine(rawLine, stream, { isInteractive = true } = {}) {
        const line = rawLine.slice(0, LIMITS.MAX_LINE_LENGTH);
        const trimmed = line.trim();

        if (!trimmed) {
          return { exit: false, clear: false };
        }

        if (state.commandCount >= LIMITS.MAX_COMMANDS) {
          const limitMsg = 'Maximum commands per session reached. Closing connection.';
          stream.write(`${limitMsg}\r\n`);
          return { exit: true, clear: false };
        }

        state.commandCount += 1;
        state.history.push(trimmed);

        let output = '';
        let exit = false;
        let clear = false;
        let baitAccessed = false;

        const localRes = runLocalCommand(trimmed, state);
        if (localRes.handled) {
          output = localRes.output || '';
          exit = Boolean(localRes.exit);
          clear = Boolean(localRes.clear);
          baitAccessed = Boolean(localRes.baitAccessed);
        } else {
          baitAccessed = commandReferencesBait(trimmed, state.cwd, state.homeDir);
          const cwdEntries = getDirEntryNames(state.fs, state.cwd);
          const simPromise = simulateCommand({
            username: state.username,
            cwd: state.cwd,
            cwdEntries,
            history: state.recentCommands.slice(-15),
            command: trimmed,
          });
          const [simOut] = await Promise.all([simPromise, randomDelay(120, 450)]);
          output = (simOut || '').replace(/\r?\n$/, '');
        }

        state.recentCommands.push({
          command: trimmed,
          output: output.slice(0, 300),
        });
        if (state.recentCommands.length > 15) {
          state.recentCommands.shift();
        }

        const iocs = extractIocs(trimmed);

        // Write terminal output to SSH client
        if (clear && isInteractive) {
          stream.write('\x1b[2J\x1b[H');
        } else if (output) {
          stream.write(`${toCrlf(output)}\r\n`);
        }

        // Persist event & emit immediately so dashboard updates in <1s
        try {
          const seq = nextSeq();
          const eventId = new mongoose.Types.ObjectId();
          const ts = new Date();
          const plainEvent = {
            _id: eventId.toString(),
            sessionId,
            seq,
            ts: ts.toISOString(),
            type: 'command',
            command: trimmed,
            output,
            iocs,
          };

          emitter?.emitEventNew(plainEvent);

          await state.sessionCreated;
          await Promise.all([
            Event.create({
              _id: eventId,
              sessionId,
              seq,
              ts,
              type: 'command',
              command: trimmed,
              output,
              iocs,
            }),
            Session.updateOne({ sessionId }, { $inc: { commandCount: 1 } }),
          ]);

          if (classifyCommand) {
            trackClassification(
              classifyCommand({
                sessionId,
                eventId,
                seq,
                command: trimmed,
                output,
                baitAccessed,
              }).catch((err) => console.error('Classifier error:', err.message))
            );
          }
        } catch (err) {
          console.error('Failed to persist command event:', err.message);
        }

        return { exit, clear };
      }

      function getPrompt() {
        const shortCwd = formatPromptCwd(state.cwd, state.homeDir);
        return `${state.username}@prod-db-02:${shortCwd}$ `;
      }

      client.on('authentication', (ctx) => {
        if (ctx.method === 'password') {
          state.passwordAttempts += 1;
          const accepted = state.passwordAttempts >= 2;
          const username = ctx.username || 'root';
          const password = ctx.password || '';

          recordAuthEvent(username, password, accepted, state.passwordAttempts);

          if (!accepted) {
            ctx.reject(['password']);
            return;
          }

          state.username = username;
          state.homeDir = getHomeDir(username);
          state.cwd = state.homeDir;
          state.fs = createInitialFs(username);

          state.sessionCreated.then(() => {
            Session.updateOne(
              { sessionId },
              { $set: { username, fsState: state.fs } }
            ).catch(() => {});
          });

          ctx.accept();
          return;
        }

        // Reject publickey / none / keyboard-interactive so client falls back to password
        ctx.reject(['password']);
      });

      client.on('ready', () => {
        client.on('session', (accept) => {
          const sshSession = accept();

          sshSession.on('pty', (acceptPty) => {
            acceptPty?.();
          });

          sshSession.on('env', (acceptEnv) => {
            acceptEnv?.();
          });

          sshSession.on('exec', (acceptExec, _rejectExec, info) => {
            const stream = acceptExec();
            state.activeStreams.add(stream);

            (async () => {
              const res = await handleCommandLine(info.command || '', stream, {
                isInteractive: false,
              });
              stream.exit(res.exit ? 0 : 0);
              stream.end();
              state.activeStreams.delete(stream);
            })().catch(() => {
              try {
                stream.exit(1);
                stream.end();
              } catch {
                // ignore
              }
              state.activeStreams.delete(stream);
            });
          });

          sshSession.on('shell', (acceptShell) => {
            const stream = acceptShell();
            state.activeStreams.add(stream);

            stream.write(`${buildBanner(srcIp)}\r\n`);
            stream.write(getPrompt());

            let lineBuffer = '';
            let escState = 'none';
            let lastWasCr = false;
            let queue = Promise.resolve();

            const enqueueLine = (submitted) => {
              queue = queue.then(async () => {
                if (state.ended) return;
                const res = await handleCommandLine(submitted, stream, {
                  isInteractive: true,
                });
                if (res.exit) {
                  stream.exit(0);
                  stream.end();
                  client.end();
                  return;
                }
                stream.write(getPrompt());
              });
            };

            stream.on('data', (chunk) => {
              const str = chunk.toString('utf8');
              for (let i = 0; i < str.length; i += 1) {
                const ch = str[i];
                const code = ch.charCodeAt(0);

                if (escState === 'esc') {
                  if (ch === '[') {
                    escState = 'csi';
                  } else if (ch === 'O') {
                    escState = 'ss3';
                  } else {
                    escState = 'none';
                  }
                  lastWasCr = false;
                  continue;
                }

                if (escState === 'csi') {
                  if (code >= 0x40 && code <= 0x7e) {
                    escState = 'none';
                  }
                  lastWasCr = false;
                  continue;
                }

                if (escState === 'ss3') {
                  escState = 'none';
                  lastWasCr = false;
                  continue;
                }

                if (code === 0x1b) {
                  escState = 'esc';
                  lastWasCr = false;
                  continue;
                }

                // Ctrl-C
                if (code === 0x03) {
                  lineBuffer = '';
                  lastWasCr = false;
                  stream.write(`^C\r\n${getPrompt()}`);
                  continue;
                }

                // Ctrl-D on empty line
                if (code === 0x04) {
                  lastWasCr = false;
                  if (lineBuffer.length === 0) {
                    enqueueLine('exit');
                    return;
                  }
                  continue;
                }

                // Backspace / DEL
                if (code === 0x7f || code === 0x08) {
                  lastWasCr = false;
                  if (lineBuffer.length > 0) {
                    lineBuffer = lineBuffer.slice(0, -1);
                    stream.write('\b \b');
                  }
                  continue;
                }

                // Enter (\r or \n)
                if (ch === '\r') {
                  lastWasCr = true;
                  const submitted = lineBuffer;
                  lineBuffer = '';
                  stream.write('\r\n');
                  enqueueLine(submitted);
                  continue;
                }

                if (ch === '\n') {
                  if (lastWasCr) {
                    lastWasCr = false;
                    continue;
                  }
                  const submitted = lineBuffer;
                  lineBuffer = '';
                  stream.write('\r\n');
                  enqueueLine(submitted);
                  continue;
                }

                lastWasCr = false;

                // Ignore other control characters
                if (code < 0x20) {
                  continue;
                }

                if (lineBuffer.length < LIMITS.MAX_LINE_LENGTH) {
                  lineBuffer += ch;
                  stream.write(ch);
                }
              }
            });

            stream.on('close', () => {
              state.activeStreams.delete(stream);
            });
          });
        });
      });

      client.on('error', () => {
        finalizeSession();
      });

      client.on('close', () => {
        finalizeSession();
      });
    }
  );

  server.listen(port, '0.0.0.0', () => {
    console.log(`SSH honeypot listening on port ${port}`);
  });

  return server;
}
