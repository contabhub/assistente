import { useEffect } from 'react';
import { useRouter } from 'next/router';
import ChatContainer from '../components/chat/ChatContainer';
import styles from '../styles/dashboard.module.css';

export default function Dashboard({ auth }) {
  const router = useRouter();

  useEffect(() => {
    // Redirecionar para login se não estiver autenticado
    if (!auth?.user) {
      router.push('/login');
    }
  }, [auth, router]);

  if (!auth?.user) {
    return null;
  }

  return (
    <div className={styles.container}>
      <ChatContainer auth={auth} />
    </div>
  );
}
