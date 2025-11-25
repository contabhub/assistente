import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { apiFetch } from '../utils/constants';
import ChatContainer from '../components/chat/ChatContainer';
import styles from '../styles/chat.module.css';

export default function Chat({ auth }) {
  const router = useRouter();
  const [conversas, setConversas] = useState([]);
  const [conversaSelecionada, setConversaSelecionada] = useState(null);

  useEffect(() => {
    if (!auth?.user) {
      router.push('/login');
      return;
    }

    carregarConversas();
  }, [auth, router]);

  const carregarConversas = async () => {
    try {
      const data = await apiFetch('/conversas');
      setConversas(data || []);
    } catch (error) {
      console.error('Erro ao carregar conversas:', error);
    }
  };

  if (!auth?.user) {
    return null;
  }

  return (
    <div className={styles.container}>
      <div className={styles.sidebar}>
        <h2>Conversas</h2>
        <button
          className={styles.newButton}
          onClick={async () => {
            try {
              const novaConversa = await apiFetch('/conversas', {
                method: 'POST',
                body: JSON.stringify({ modo: 'texto' }),
              });
              setConversaSelecionada(novaConversa.id);
              carregarConversas();
            } catch (error) {
              console.error('Erro ao criar conversa:', error);
            }
          }}
        >
          Nova Conversa
        </button>
        <div className={styles.list}>
          {conversas.map((conv) => (
            <div
              key={conv.id}
              className={`${styles.item} ${conversaSelecionada === conv.id ? styles.active : ''}`}
              onClick={() => setConversaSelecionada(conv.id)}
            >
              <p className={styles.titulo}>{conv.titulo || 'Nova conversa'}</p>
              <span className={styles.modo}>{conv.modo}</span>
            </div>
          ))}
        </div>
      </div>
      <div className={styles.chat}>
        <ChatContainer auth={auth} conversaId={conversaSelecionada} />
      </div>
    </div>
  );
}

