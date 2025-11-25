import { useState } from 'react';
import { Send } from 'lucide-react';
import styles from './MessageInput.module.css';

export default function MessageInput({ onSend, disabled }) {
  const [mensagem, setMensagem] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (mensagem.trim() && !disabled) {
      onSend(mensagem);
      setMensagem('');
    }
  };

  return (
    <form onSubmit={handleSubmit} className={styles.container}>
      <input
        type="text"
        value={mensagem}
        onChange={(e) => setMensagem(e.target.value)}
        placeholder="Digite sua mensagem..."
        disabled={disabled}
        className={styles.input}
      />
      <button
        type="submit"
        disabled={disabled || !mensagem.trim()}
        className={styles.button}
      >
        <Send size={20} />
      </button>
    </form>
  );
}

