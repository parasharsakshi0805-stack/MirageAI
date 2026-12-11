import express from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { config } from '../config.js';
import { Session } from '../models/Session.js';
import { Event } from '../models/Event.js';

function escapeCsvCell(value) {
  const str = String(value ?? '');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

async function aggregateIndicators({ type, limit }) {
  const pipeline = [
    { $match: { 'iocs.0': { $exists: true } } },
    { $unwind: '$iocs' },
  ];

  if (type && ['ipv4', 'url', 'domain'].includes(type)) {
    pipeline.push({ $match: { 'iocs.type': type } });
  }

  pipeline.push(
    {
      $group: {
        _id: { value: '$iocs.value', type: '$iocs.type' },
        count: { $sum: 1 },
        firstSeen: { $min: '$ts' },
        lastSeen: { $max: '$ts' },
      },
    },
    { $sort: { lastSeen: -1, count: -1 } },
    { $limit: limit },
    {
      $project: {
        _id: 0,
        value: '$_id.value',
        type: '$_id.type',
        count: 1,
        firstSeen: 1,
        lastSeen: 1,
      },
    }
  );

  return Event.aggregate(pipeline);
}

export function createApiRouter({ profileSession } = {}) {
  const router = express.Router();

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
  });

  router.use(limiter);

  router.get('/health', (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    res.status(dbReady ? 200 : 503).json({
      status: dbReady ? 'ok' : 'degraded',
      db: dbReady ? 'connected' : 'disconnected',
      uptime: process.uptime(),
    });
  });

  router.use((req, res, next) => {
    const token = req.headers['x-dashboard-token'];
    if (!token || token !== config.DASHBOARD_TOKEN) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    return next();
  });

  router.get('/sessions', async (req, res, next) => {
    try {
      const { status, cursor } = req.query;
      const parsedLimit = Number.parseInt(req.query.limit, 10);
      const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 50;

      const filter = {};
      if (status === 'active' || status === 'ended') {
        filter.status = status;
      }

      if (cursor && typeof cursor === 'string') {
        const [tsStr, idStr] = cursor.split('|');
        const ts = new Date(tsStr);
        if (!Number.isNaN(ts.getTime()) && idStr && mongoose.Types.ObjectId.isValid(idStr)) {
          const oid = new mongoose.Types.ObjectId(idStr);
          filter.$or = [
            { startedAt: { $lt: ts } },
            { startedAt: ts, _id: { $lt: oid } },
          ];
        } else if (!Number.isNaN(ts.getTime())) {
          filter.startedAt = { $lt: ts };
        }
      }

      const docs = await Session.find(filter)
        .select('-fsState')
        .sort({ startedAt: -1, _id: -1 })
        .limit(limit + 1)
        .lean();

      const hasMore = docs.length > limit;
      const sessions = hasMore ? docs.slice(0, limit) : docs;
      const last = sessions[sessions.length - 1];
      const nextCursor =
        hasMore && last ? `${new Date(last.startedAt).toISOString()}|${last._id}` : null;

      res.json({ sessions, nextCursor });
    } catch (err) {
      next(err);
    }
  });

  router.get('/sessions/:id', async (req, res, next) => {
    try {
      const { id } = req.params;
      const session = await Session.findOne({ sessionId: id }).lean();
      if (!session) {
        return res.status(404).json({ error: 'Session not found' });
      }
      const events = await Event.find({ sessionId: id }).sort({ seq: 1 }).lean();
      return res.json({ session, events });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/sessions/:id/profile', async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!profileSession) {
        return res.status(503).json({ error: 'Profiler unavailable' });
      }
      const session = await profileSession(id);
      if (!session) {
        return res.status(404).json({ error: 'Session not found' });
      }
      return res.json({ session });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/stats', async (_req, res, next) => {
    try {
      const now = new Date();
      const windowStart = new Date(now.getTime() - 23 * 60 * 60 * 1000);
      windowStart.setUTCMinutes(0, 0, 0);

      const [
        totalSessions,
        activeSessions,
        totalCommands,
        distinctIps,
        techniqueFrequency,
        topCredentials,
        hourlyRaw,
      ] = await Promise.all([
        Session.countDocuments({}),
        Session.countDocuments({ status: 'active' }),
        Event.countDocuments({ type: 'command' }),
        Session.distinct('srcIp'),
        Event.aggregate([
          { $match: { 'classification.techniqueId': { $exists: true } } },
          {
            $group: {
              _id: '$classification.techniqueId',
              techniqueName: { $first: '$classification.techniqueName' },
              tactic: { $first: '$classification.tactic' },
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1, _id: 1 } },
          {
            $project: {
              _id: 0,
              techniqueId: '$_id',
              techniqueName: 1,
              tactic: 1,
              count: 1,
            },
          },
        ]),
        Event.aggregate([
          { $match: { type: 'auth', credentials: { $exists: true } } },
          {
            $group: {
              _id: {
                username: '$credentials.username',
                password: '$credentials.password',
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 10 },
          {
            $project: {
              _id: 0,
              username: '$_id.username',
              password: '$_id.password',
              count: 1,
            },
          },
        ]),
        Event.aggregate([
          { $match: { type: 'command', ts: { $gte: windowStart } } },
          {
            $group: {
              _id: {
                $dateToString: { format: '%Y-%m-%dT%H:00:00.000Z', date: '$ts' },
              },
              count: { $sum: 1 },
            },
          },
        ]),
      ]);

      const hourMap = new Map(hourlyRaw.map((h) => [h._id, h.count]));
      const commandsPerHour = [];
      for (let i = 0; i < 24; i += 1) {
        const bucket = new Date(windowStart.getTime() + i * 60 * 60 * 1000);
        const key = bucket.toISOString().slice(0, 13) + ':00:00.000Z';
        commandsPerHour.push({
          hour: key,
          count: hourMap.get(key) || 0,
        });
      }

      res.json({
        totalSessions,
        activeSessions,
        totalCommands,
        distinctSourceIps: distinctIps.length,
        techniqueFrequency,
        topCredentials,
        commandsPerHour,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/indicators', async (req, res, next) => {
    try {
      const { type } = req.query;
      const parsedLimit = Number.parseInt(req.query.limit, 10);
      const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 1000) : 200;

      const indicators = await aggregateIndicators({ type, limit });
      res.json({ indicators });
    } catch (err) {
      next(err);
    }
  });

  router.get('/indicators/export', async (req, res, next) => {
    try {
      const format = req.query.format === 'csv' ? 'csv' : 'json';
      const type = req.query.type;
      const indicators = await aggregateIndicators({ type, limit: 5000 });

      if (format === 'csv') {
        const header = 'value,type,count,firstSeen,lastSeen';
        const rows = indicators.map((row) =>
          [
            escapeCsvCell(row.value),
            escapeCsvCell(row.type),
            escapeCsvCell(row.count),
            escapeCsvCell(row.firstSeen ? new Date(row.firstSeen).toISOString() : ''),
            escapeCsvCell(row.lastSeen ? new Date(row.lastSeen).toISOString() : ''),
          ].join(',')
        );
        const csv = [header, ...rows].join('\r\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="mirage-indicators.csv"');
        return res.send(csv);
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="mirage-indicators.json"');
      return res.send(JSON.stringify(indicators, null, 2));
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
