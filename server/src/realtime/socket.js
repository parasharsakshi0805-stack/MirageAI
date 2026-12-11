import { Server } from 'socket.io';
import { config } from '../config.js';

export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: config.CLIENT_ORIGIN,
      methods: ['GET', 'POST'],
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake?.auth?.token;
    if (!token || token !== config.DASHBOARD_TOKEN) {
      return next(new Error('Unauthorized'));
    }
    return next();
  });

  io.on('connection', (socket) => {
    socket.on('error', (err) => {
      console.error('Socket client error:', err.message);
    });
  });

  return {
    io,
    emitSessionStart(session) {
      io.emit('session:start', session);
    },
    emitEventNew(event) {
      io.emit('event:new', event);
    },
    emitEventClassified(event) {
      io.emit('event:classified', event);
    },
    emitSessionEnd(session) {
      io.emit('session:end', session);
    },
    emitSessionProfile(session) {
      io.emit('session:profile', session);
    },
  };
}
