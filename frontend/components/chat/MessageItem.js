import styles from './MessageItem.module.css';

export default function MessageItem({ mensagem }) {
  const isUsuario = mensagem.papel === 'usuario';
  const isAssistente = mensagem.papel === 'assistente';

  return (
    <div
      className={`${styles.message} ${
        isUsuario ? styles.usuario : isAssistente ? styles.assistente : ''
      }`}
    >
      <div className={styles.content}>
        <p className={styles.text}>{mensagem.conteudo}</p>
        {mensagem.criado_em && (
          <span className={styles.timestamp}>
            {new Date(mensagem.criado_em).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        )}
      </div>
    </div>
  );
}

