import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { apiFetch } from '../utils/constants';
import styles from '../styles/tarefas.module.css';

export default function Tarefas({ auth }) {
  const router = useRouter();
  const [tarefas, setTarefas] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth?.user) {
      router.push('/login');
      return;
    }

    carregarTarefas();
  }, [auth, router]);

  const carregarTarefas = async () => {
    try {
      setLoading(true);
      const data = await apiFetch('/tarefas');
      setTarefas(data || []);
    } catch (error) {
      console.error('Erro ao carregar tarefas:', error);
    } finally {
      setLoading(false);
    }
  };

  if (!auth?.user) {
    return null;
  }

  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Tarefas</h1>
      {loading ? (
        <p>Carregando...</p>
      ) : tarefas.length === 0 ? (
        <p>Nenhuma tarefa encontrada.</p>
      ) : (
        <div className={styles.list}>
          {tarefas.map((tarefa) => (
            <div key={tarefa.id} className={styles.card}>
              <h3>{tarefa.titulo}</h3>
              {tarefa.descricao && <p>{tarefa.descricao}</p>}
              <span className={styles.status}>{tarefa.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

