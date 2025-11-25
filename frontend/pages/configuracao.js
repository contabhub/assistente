import { useEffect } from 'react';
import { useRouter } from 'next/router';
import styles from '../styles/configuracao.module.css';

export default function Configuracao({ auth }) {
  const router = useRouter();

  useEffect(() => {
    if (!auth?.user) {
      router.push('/login');
    }
  }, [auth, router]);

  if (!auth?.user) {
    return null;
  }

  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Configurações</h1>
      <p>Página de configurações em desenvolvimento...</p>
    </div>
  );
}

