import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_API_BASE || undefined;

export function connectSocket(token) {
  return io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });
}
