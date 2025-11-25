import { useRouter } from 'next/router';
import Header from '../menu/Header';
import Sidebar from './Sidebar';
import styles from './Layout.module.css';

export default function Layout({ children, auth }) {
  const router = useRouter();

  // Não mostrar layout em páginas de autenticação
  if (router.pathname === '/login' || router.pathname === '/register') {
    return <>{children}</>;
  }

  // Não mostrar layout se não estiver autenticado
  if (!auth?.user) {
    return <>{children}</>;
  }

  return (
    <div className={styles.container}>
      <Header auth={auth} />
      <div className={styles.content}>
        <Sidebar auth={auth} />
        <main className={styles.main}>
          {children}
        </main>
      </div>
    </div>
  );
}

