import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { apiFetch } from '../utils/constants';
import styles from '../styles/dispositivos.module.css';

export default function Dispositivos({ auth }) {
  const router = useRouter();
  const [dispositivos, setDispositivos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth?.user) {
      router.push('/login');
      return;
    }

    carregarDispositivos();
  }, [auth, router]);

  const carregarDispositivos = async () => {
    try {
      setLoading(true);
      const data = await apiFetch('/dispositivos');
      setDispositivos(data || []);
    } catch (error) {
      console.error('Erro ao carregar dispositivos:', error);
    } finally {
      setLoading(false);
    }
  };

  if (!auth?.user) {
    return null;
  }

  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Dispositivos</h1>
      {loading ? (
        <p>Carregando...</p>
      ) : dispositivos.length === 0 ? (
        <p>Nenhum dispositivo encontrado.</p>
      ) : (
        <div className={styles.grid}>
          {dispositivos.map((device) => (
            <div key={device.id} className={styles.card}>
              <h3>{device.nome}</h3>
              <p>Status: {device.online ? 'Online' : 'Offline'}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

