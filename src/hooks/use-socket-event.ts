import { useEffect } from 'react';

import { useAuth } from '@/context/auth-context';
import { connectSocket } from '@/lib/socket';
import { AuthService } from '@/services/auth.service';

// Dengarkan satu event Socket.IO selama komponen tampil dan user sudah login.
export function useSocketEvent<T>(event: string, handler: (data: T) => void) {
  const { token, withAuth } = useAuth();

  useEffect(() => {
    if (!token) return;
    const socket = connectSocket(token);
    // Ditolak backend (token kedaluwarsa saat reconnect): socket berhenti mencoba.
    // Panggilan ber-token memicu refresh; token baru membuat koneksi ulang.
    const onConnectError = () => {
      if (!socket.active) withAuth(AuthService.profile).catch(() => {});
    };
    socket.on(event, handler);
    socket.on('connect_error', onConnectError);
    return () => {
      socket.off(event, handler);
      socket.off('connect_error', onConnectError);
    };
  }, [token, event, handler, withAuth]);
}
