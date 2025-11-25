import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff } from 'lucide-react';
import styles from './VoiceControls.module.css';

export default function VoiceControls({ ws, conversaId, onCreateConversa }) {
  const [isRecording, setIsRecording] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  useEffect(() => {
    if (!ws.connected) return;

    const handleVoiceStarted = () => {
      setVoiceActive(true);
    };

    const handleVoiceStopped = () => {
      setVoiceActive(false);
      setIsRecording(false);
    };

    ws.on('voice:started', handleVoiceStarted);
    ws.on('voice:stopped', handleVoiceStopped);

    return () => {
      ws.off('voice:started', handleVoiceStarted);
      ws.off('voice:stopped', handleVoiceStopped);
    };
  }, [ws.connected]);

  const startVoice = async () => {
    try {
      let currentConversaId = conversaId;
      if (!currentConversaId) {
        currentConversaId = await onCreateConversa();
      }

      ws.startVoice(currentConversaId);

      // Iniciar captura de áudio
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm',
      });

      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
          // Converter para base64 e enviar
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64Audio = reader.result.split(',')[1];
            ws.sendAudioChunk(base64Audio, `chunk-${Date.now()}`);
          };
          reader.readAsDataURL(event.data);
        }
      };

      mediaRecorder.start(500); // Chunk a cada 500ms
      setIsRecording(true);
    } catch (error) {
      console.error('Erro ao iniciar voz:', error);
      alert('Erro ao acessar microfone. Verifique as permissões.');
    }
  };

  const stopVoice = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
      mediaRecorderRef.current = null;
      setIsRecording(false);
    }

    if (voiceActive) {
      ws.stopVoice();
    }
  };

  return (
    <div className={styles.container}>
      <button
        className={`${styles.button} ${isRecording ? styles.recording : ''}`}
        onClick={isRecording ? stopVoice : startVoice}
        disabled={!ws.connected}
      >
        {isRecording ? <MicOff size={24} /> : <Mic size={24} />}
        <span>{isRecording ? 'Parar' : 'Iniciar Voz'}</span>
      </button>
      {voiceActive && (
        <div className={styles.status}>
          <span className={styles.statusDot}></span>
          Ouvindo...
        </div>
      )}
    </div>
  );
}

