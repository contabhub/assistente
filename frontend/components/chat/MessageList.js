import { useEffect, useRef } from 'react';
import MessageItem from './MessageItem';
import styles from './MessageList.module.css';

export default function MessageList({ mensagens, loading }) {
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [mensagens]);

  if (loading && mensagens.length === 0) {
    return (
      <div className={styles.container}>
        <div className={styles.loading}>Carregando mensagens...</div>
      </div>
    );
  }

  if (mensagens.length === 0) {
    return (
      <div className={styles.container}>
        <div className={styles.empty}>
          <p>Nenhuma mensagem ainda.</p>
          <p className={styles.emptySubtitle}>Comece uma conversa com o Jarvis!</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.messages}>
        {mensagens.map((msg) => (
          <MessageItem key={msg.id} mensagem={msg} />
        ))}
        <div ref={messagesEndRef} />
      </div>
    </div>
  );
}

