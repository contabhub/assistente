import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { WS_URL } from '../utils/constants';

export function useWebSocket(auth) {
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!auth?.user) {
      return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
      return;
    }

    // Conecta ao WebSocket
    const socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('✅ WebSocket conectado');
      setConnected(true);
      setError(null);
    });

    socket.on('connected', (data) => {
      console.log('✅ Sessão WebSocket confirmada:', data);
    });

    socket.on('disconnect', () => {
      console.log('❌ WebSocket desconectado');
      setConnected(false);
    });

    socket.on('error', (err) => {
      console.error('❌ Erro WebSocket:', err);
      setError(err.message || 'Erro na conexão WebSocket');
    });

    socket.on('connect_error', (err) => {
      console.error('❌ Erro ao conectar WebSocket:', err);
      setError(err.message || 'Erro ao conectar');
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [auth?.user]);

  const sendMessage = useCallback((conversaId, conteudo) => {
    if (!socketRef.current || !connected) {
      throw new Error('WebSocket não conectado');
    }

    socketRef.current.emit('message:text', {
      conversa_id: conversaId,
      conteudo,
    });
  }, [connected]);

  const sendAudioChunk = useCallback((chunk, chunkId) => {
    if (!socketRef.current || !connected) {
      throw new Error('WebSocket não conectado');
    }

    socketRef.current.emit('audio:chunk', {
      chunk,
      chunkId,
    });
  }, [connected]);

  const startVoice = useCallback((conversaId) => {
    if (!socketRef.current || !connected) {
      throw new Error('WebSocket não conectado');
    }

    socketRef.current.emit('voice:start', {
      conversa_id: conversaId,
    });
  }, [connected]);

  const stopVoice = useCallback(() => {
    if (!socketRef.current || !connected) {
      return;
    }

    socketRef.current.emit('voice:stop');
  }, [connected]);

  const on = useCallback((event, callback) => {
    if (!socketRef.current) {
      return;
    }

    socketRef.current.on(event, callback);
  }, []);

  const off = useCallback((event, callback) => {
    if (!socketRef.current) {
      return;
    }

    socketRef.current.off(event, callback);
  }, []);

  return {
    connected,
    error,
    sendMessage,
    sendAudioChunk,
    startVoice,
    stopVoice,
    on,
    off,
    socket: socketRef.current,
  };
}

