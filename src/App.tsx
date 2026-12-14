import { useAutoBackup } from './lib/backup';
import { useUI, type Tab } from './ui';
import { Today } from './screens/Today';
import { Plan } from './screens/Plan';
import { Progress } from './screens/Progress';
import { Guide } from './screens/Guide';
import { SessionSheetHost } from './components/SessionSheet';
import { CheckInHost } from './components/CheckInSheet';
import { Icon } from './components/Icon';
import { useStravaAutoSync } from './lib/useStrava';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'plan', label: 'Plan', icon: 'plan' },
  { id: 'progress', label: 'Progress', icon: 'progress' },
  { id: 'guide', label: 'Guide', icon: 'guide' },
];

export default function App() {
  const { tab, setTab, toast } = useUI();
  useStravaAutoSync();
  useAutoBackup();
  return (
    <>
      <main className="app">
        {tab === 'today' && <Today />}
        {tab === 'plan' && <Plan />}
        {tab === 'progress' && <Progress />}
        {tab === 'guide' && <Guide />}
      </main>
      <nav className="nav" aria-label="Main">
        <div className="nav-inner">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
              <Icon name={t.icon} size={22} />
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      <SessionSheetHost />
      <CheckInHost />
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
