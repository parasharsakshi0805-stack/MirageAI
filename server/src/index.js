import dns from 'node:dns';
import http from 'node:http';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import mongoose from 'mongoose';
import { config } from './config.js';
import { Session } from './models/Session.js';
import { createApiRouter } from './routes/api.js';
import { initSocketServer } from './realtime/socket.js';
import { startSshServer } from './honeypot/sshServer.js';
import { simulateCommand } from './honeypot/simulator.js';
import { extractIocs } from './analysis/iocs.js';
import { createClassifier } from './analysis/classifier.js';
import { createProfiler } from './analysis/profiler.js';

async function connectMongo() {
  try {
    await mongoose.connect(config.MONGODB_URI);
  } catch (err) {
    const isSrvRefused =
      config.MONGODB_URI.startsWith('mongodb+srv://') &&
      err?.code === 'ECONNREFUSED' &&
      err?.syscall === 'querySrv';
    if (!isSrvRefused) throw err;

    const servers = dns.getServers();
    const onlyLoopback = servers.every((s) => s === '127.0.0.1' || s === '::1');
    if (!onlyLoopback) throw err;

    dns.setServers(['1.1.1.1', '8.8.8.8']);
    await mongoose.connect(config.MONGODB_URI);
  }
}

async function main() {
  await connectMongo();
  console.log('Connected to MongoDB');

  await Session.updateMany(
    { status: 'active' },
    { $set: { status: 'ended', endedAt: new Date() } }
  );

  const app = express();
  app.use(helmet());
  app.use(
    cors({
      origin: config.CLIENT_ORIGIN,
      credentials: false,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const httpServer = http.createServer(app);
  const emitter = initSocketServer(httpServer);
  const classifyCommand = createClassifier(emitter);
  const profileSession = createProfiler(emitter);

  app.use('/api', createApiRouter({ profileSession }));

  app.use((err, _req, res, _next) => {
    console.error('Unhandled API error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  httpServer.listen(config.HTTP_PORT, () => {
    console.log(`HTTP server listening on port ${config.HTTP_PORT}`);
  });

  startSshServer(config.SSH_PORT, {
    simulateCommand,
    extractIocs,
    classifyCommand,
    profileSession,
    emitter,
  });
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
