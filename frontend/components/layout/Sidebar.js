import { useRouter } from 'next/router';
import { MessageCircle, Home, Lightbulb, CheckSquare, Settings, Zap } from 'lucide-react';
import styles from './Sidebar.module.css';

export default function Sidebar({ auth }) {
  const router = useRouter();

  const menuItems = [
    { icon: Home, label: 'Dashboard', path: '/' },
    { icon: MessageCircle, label: 'Chat', path: '/chat' },
    { icon: Lightbulb, label: 'Dispositivos', path: '/dispositivos' },
    { icon: CheckSquare, label: 'Tarefas', path: '/tarefas' },
    { icon: Zap, label: 'Automações', path: '/automacoes' },
    { icon: Settings, label: 'Configurações', path: '/configuracao' },
  ];

  const isActive = (path) => {
    if (path === '/') {
      return router.pathname === '/';
    }
    return router.pathname.startsWith(path);
  };

  return (
    <aside className={styles.sidebar}>
      <nav className={styles.nav}>
        {menuItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.path}
              className={`${styles.navItem} ${isActive(item.path) ? styles.navItemActive : ''}`}
              onClick={() => router.push(item.path)}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

