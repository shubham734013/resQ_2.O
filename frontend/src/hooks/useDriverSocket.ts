import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { API_BASE_URL } from '../services/apiConfig';

const socketBaseUrl = () => API_BASE_URL.replace(/\/api\/v1\/?$/, '');

export function useDriverSocket(driverId?: string, activeTripId?: string) {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!driverId) return;
    const socket = io(socketBaseUrl(), {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });
    socketRef.current = socket;

    const markEvent = () => setLastEventAt(new Date().toISOString());

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('tracking:subscribe', { type: 'driver', id: driverId });
      if (activeTripId) {
        socket.emit('tracking:subscribe', { type: 'trip', id: activeTripId });
      }
      void queryClient.invalidateQueries({ queryKey: ['ambulance-driver'] });
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    const onDispatchOffer = () => {
      markEvent();
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([220, 120, 220]);
        } catch {
          // Vibration may be blocked by browser policy
        }
      }
      void queryClient.invalidateQueries({ queryKey: ['ambulance-driver', 'dispatch-offers'] });
      void queryClient.invalidateQueries({ queryKey: ['ambulance-driver', 'status'] });
    };

    const onDispatchUpdate = () => {
      markEvent();
      void queryClient.invalidateQueries({ queryKey: ['ambulance-driver', 'dispatch-offers'] });
      void queryClient.invalidateQueries({ queryKey: ['ambulance-driver', 'status'] });
    };

    const onTripUpdate = () => {
      markEvent();
      void queryClient.invalidateQueries({ queryKey: ['ambulance-driver', 'trip'] });
      void queryClient.invalidateQueries({ queryKey: ['ambulance-driver', 'trips'] });
      void queryClient.invalidateQueries({ queryKey: ['ambulance-driver', 'status'] });
    };

    const onDriverStatus = () => {
      markEvent();
      void queryClient.invalidateQueries({ queryKey: ['ambulance-driver', 'status'] });
    };

    const onMessage = () => {
      markEvent();
      void queryClient.invalidateQueries({ queryKey: ['emergency-messages'] });
    };

    socket.on('dispatch:offer', onDispatchOffer);
    socket.on('dispatch:accepted', onDispatchUpdate);
    socket.on('dispatch:rejected', onDispatchUpdate);
    socket.on('dispatch:expired', onDispatchUpdate);
    socket.on('dispatch:offer-expired', onDispatchUpdate);
    socket.on('dispatch:reassigned', onDispatchUpdate);
    socket.on('trip:updated', onTripUpdate);
    socket.on('tracking:status', onTripUpdate);
    socket.on('hospital:acknowledged', onTripUpdate);
    socket.on('driver:status', onDriverStatus);
    socket.on('driver:duty:update', onDriverStatus);
    socket.on('driver:sos-updated', onDriverStatus);
    socket.on('message:received', onMessage);

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [driverId, activeTripId, queryClient]);

  return { connected, lastEventAt, socket: socketRef.current };
}
