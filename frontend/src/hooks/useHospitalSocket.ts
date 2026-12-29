import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { API_BASE_URL } from '../services/apiConfig';

const socketBaseUrl = () => API_BASE_URL.replace(/\/api\/v1\/?$/, '');

export function useHospitalSocket(hospitalId?: string, enabled = true) {
  const qc = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!hospitalId || !enabled) return;
    const socket = io(socketBaseUrl(), {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('tracking:subscribe', { type: 'hospital-operations', id: hospitalId });
      void qc.invalidateQueries({ queryKey: ['hospital'] });
    });

    socket.on('disconnect', () => setConnected(false));

    const invalidateHospital = () => {
      void qc.invalidateQueries({ queryKey: ['hospital'] });
    };

    socket.on('hospital:incoming-patient', invalidateHospital);
    socket.on('hospital:emergency-updated', invalidateHospital);
    socket.on('hospital:capacity-updated', invalidateHospital);
    socket.on('hospital:bed-reserved', invalidateHospital);
    socket.on('hospital:department-updated', invalidateHospital);
    socket.on('hospital:resource-updated', invalidateHospital);
    socket.on('hospital:diversion-requested', invalidateHospital);
    socket.on('hospital:transfer-updated', invalidateHospital);
    socket.on('hospital:incident-updated', invalidateHospital);
    socket.on('trip:updated', invalidateHospital);
    socket.on('message:received', invalidateHospital);

    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, [hospitalId, enabled, qc]);

  return { connected };
}
