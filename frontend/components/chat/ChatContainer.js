import { useState, useEffect, useRef } from 'react';
import { useWebSocket } from '../../hooks/useWebSocket';
import { apiFetch } from '../../utils/constants';
import MessageList from './MessageList';
import MessageInput from './MessageInput';
import VoiceControls from './VoiceControls';
import styles from './ChatContainer.module.css';

export default function ChatContainer({ auth, conversaId: initialConversaId }) {
  const [conversaId, setConversaId] = useState(initialConversaId);
  const [mensagens, setMensagens] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modo, setModo] = useState('texto'); // 'texto' ou 'voz'
  const ws = useWebSocket(auth);
  const streamingRef = useRef(false);

  // Carregar mensagens quando conversa mudar
  useEffect(() => {
    if (conversaId) {
      carregarMensagens();
    }
  }, [conversaId]);

  // Configurar listeners do WebSocket
  useEffect(() => {
    if (!ws.connected) return;

    const handleMessageChunk = (data) => {
      streamingRef.current = true;
      setMensagens((prev) => {
        // IMPORTANTE: chunks sempre são da mensagem do ASSISTENTE
        // Procura mensagem do assistente com esse ID
        const existingMsg = prev.find((msg) => msg.id === data.mensagemId && msg.papel === 'assistente');
        
        if (existingMsg) {
          // Atualiza mensagem existente do assistente
          return prev.map((msg) =>
            msg.id === data.mensagemId && msg.papel === 'assistente'
              ? { ...msg, conteudo: (msg.conteudo || '') + data.chunk }
              : msg // Mantém todas as outras mensagens intactas (incluindo do usuário)
          );
        } else {
          // Verifica se não existe antes de criar
          const alreadyExists = prev.some((msg) => msg.id === data.mensagemId);
          if (alreadyExists) {
            return prev; // Não duplica
          }
          
          // Cria nova mensagem do assistente apenas se não existir
          return [
            ...prev,
            {
              id: data.mensagemId,
              papel: 'assistente',
              conteudo: data.chunk,
              criado_em: new Date().toISOString(),
            },
          ];
        }
      });
    };

    const handleMessageComplete = (data) => {
      streamingRef.current = false;
      // Atualizar mensagem final do ASSISTENTE
      setMensagens((prev) => {
        // Procura mensagem do ASSISTENTE com esse ID
        const msgIndex = prev.findIndex(
          (msg) => msg.id === data.mensagemId && msg.papel === 'assistente'
        );
        
        if (msgIndex !== -1) {
          // Atualiza mensagem existente do assistente
          const newMessages = [...prev];
          newMessages[msgIndex] = {
            ...newMessages[msgIndex],
            conteudo: data.resposta,
            id: data.mensagemId, // Mantém o ID correto
          };
          return newMessages;
        }
        
        // Se não encontrou, cria nova mensagem do assistente
        return [
          ...prev,
          {
            id: data.mensagemId,
            papel: 'assistente',
            conteudo: data.resposta,
            criado_em: new Date().toISOString(),
          },
        ];
      });
    };

    const handleMessageSaved = (data) => {
      // Atualiza mensagem temporária do usuário com ID real do backend
      setMensagens((prev) => {
        // Procura última mensagem temporária do usuário
        const tempMsgIndex = prev.findIndex(
          (msg) => msg.papel === 'usuario' && msg.id?.startsWith('temp-')
        );
        
        if (tempMsgIndex !== -1) {
          // Substitui mensagem temporária pela real
          const newMessages = [...prev];
          newMessages[tempMsgIndex] = {
            ...newMessages[tempMsgIndex],
            id: data.mensagemId,
          };
          return newMessages;
        }
        
        // Se não encontrou temporária, verifica se já existe com esse ID
        const alreadyExists = prev.some((msg) => msg.id === data.mensagemId);
        if (alreadyExists) {
          return prev; // Não duplica
        }
        
        // Cria nova apenas se não existir
        return [
          ...prev,
          {
            id: data.mensagemId,
            papel: 'usuario',
            conteudo: '', // Será preenchido pela mensagem original
            criado_em: new Date().toISOString(),
          },
        ];
      });
    };

    ws.on('message:chunk', handleMessageChunk);
    ws.on('message:complete', handleMessageComplete);
    ws.on('message:saved', handleMessageSaved);

    return () => {
      ws.off('message:chunk', handleMessageChunk);
      ws.off('message:complete', handleMessageComplete);
      ws.off('message:saved', handleMessageSaved);
    };
  }, [ws.connected]);

  const carregarMensagens = async () => {
    try {
      setLoading(true);
      const data = await apiFetch(`/mensagens/conversa/${conversaId}?limit=50`);
      setMensagens(data || []);
    } catch (error) {
      console.error('Erro ao carregar mensagens:', error);
    } finally {
      setLoading(false);
    }
  };

  const criarConversa = async () => {
    try {
      const data = await apiFetch('/conversas', {
        method: 'POST',
        body: JSON.stringify({ modo: 'texto' }),
      });
      setConversaId(data.id);
      return data.id;
    } catch (error) {
      console.error('Erro ao criar conversa:', error);
      throw error;
    }
  };

  const enviarMensagem = async (conteudo) => {
    if (!conteudo.trim()) return;

    let currentConversaId = conversaId;
    if (!currentConversaId) {
      currentConversaId = await criarConversa();
    }

    // Adiciona mensagem do usuário imediatamente (temporária)
    const tempId = `temp-${Date.now()}`;
    const userMessage = {
      id: tempId,
      papel: 'usuario',
      conteudo,
      criado_em: new Date().toISOString(),
    };
    setMensagens((prev) => [...prev, userMessage]);

    // Envia via WebSocket
    try {
      ws.sendMessage(currentConversaId, conteudo);
    } catch (error) {
      console.error('Erro ao enviar mensagem:', error);
      // Remove mensagem temporária em caso de erro
      setMensagens((prev) => prev.filter((msg) => msg.id !== tempId));
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.title}>Jarvis</h2>
        <div className={styles.modeToggle}>
          <button
            className={`${styles.modeButton} ${modo === 'texto' ? styles.active : ''}`}
            onClick={() => setModo('texto')}
          >
            Texto
          </button>
          <button
            className={`${styles.modeButton} ${modo === 'voz' ? styles.active : ''}`}
            onClick={() => setModo('voz')}
          >
            Voz
          </button>
        </div>
      </div>

      <MessageList mensagens={mensagens} loading={loading} />

      {modo === 'texto' ? (
        <MessageInput onSend={enviarMensagem} disabled={!ws.connected} />
      ) : (
        <VoiceControls
          ws={ws}
          conversaId={conversaId}
          onCreateConversa={criarConversa}
        />
      )}
    </div>
  );
}

