import { io, type Socket } from 'socket.io-client';

import { API_URL } from '@/lib/api';

// Server Socket.IO menempel di server HTTP backend yang sama (tanpa prefix /api/v1).
const SOCKET_URL = API_URL.replace(/\/api\/v1$/, '');

let socket: Socket | null = null;
let socketToken: string | null = null;

// Satu koneksi bersama; dibuat ulang bila token berganti (backend cek token hanya saat handshake).
export function connectSocket(token: string) {
  if (socket && socketToken === token) return socket;
  socket?.disconnect();
  socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket'] });
  socketToken = token;
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
  socketToken = null;
}
