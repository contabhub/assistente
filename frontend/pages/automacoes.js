import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { apiFetch } from '../utils/constants';
import styles from '../styles/automacoes.module.css';

export default function Automacoes({ auth }) {
  const router = useRouter();
  const [automacoes, setAutomacoes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth?.user) {
      router.push('/login');
      return;
    }

    carregarAutomacoes();
  }, [auth, router]);

  const carregarAutomacoes = async () => {
    try {
      setLoading(true);
      const data = await apiFetch('/automacoes');
      setAutomacoes(data || []);
    } catch (error) {
      console.error('Erro ao carregar automações:', error);
    } finally {
      setLoading(false);
    }
  };

  if (!auth?.user) {
    return null;
  }

  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Automações</h1>
      {loading ? (
        <p>Carregando...</p>
      ) : automacoes.length === 0 ? (
        <p>Nenhuma automação encontrada.</p>
      ) : (
        <div className={styles.list}>
          {automacoes.map((automacao) => (
            <div key={automacao.id} className={styles.card}>
              <h3>{automacao.nome}</h3>
              <span className={`${styles.status} ${automacao.ativa ? styles.ativa : styles.inativa}`}>
                {automacao.ativa ? 'Ativa' : 'Inativa'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

