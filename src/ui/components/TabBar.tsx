import { CalendarDays, Scale, TrendingUp } from 'lucide-react';
import { hapticTap } from '../utils/haptics';

export type AppTab = 'today' | 'trends' | 'history';

interface TabBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const TABS: Array<{ id: AppTab; label: string; Icon: typeof Scale }> = [
  { id: 'today', label: 'Today', Icon: Scale },
  { id: 'trends', label: 'Trends', Icon: TrendingUp },
  { id: 'history', label: 'History', Icon: CalendarDays },
];

export function TabBar({ activeTab, onSelectTab }: TabBarProps) {
  const handleSelect = (tab: AppTab) => {
    if (tab !== activeTab) {
      hapticTap();
      onSelectTab(tab);
    }
  };

  return (
    <>
      <aside className="sidebar" aria-label="Main navigation">
        <div className="sidebar-brand">Scale Snap</div>
        {TABS.map(({ id, label, Icon }) => {
          const isCurrent = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              className="sidebar-item"
              aria-current={isCurrent ? 'page' : undefined}
              onClick={() => handleSelect(id)}
            >
              <Icon size={20} strokeWidth={isCurrent ? 2.25 : 1.75} aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </aside>

      <nav className="tabbar" aria-label="Main navigation">
        {TABS.map(({ id, label, Icon }) => {
          const isCurrent = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              className="tab-item"
              aria-current={isCurrent ? 'page' : undefined}
              onClick={() => handleSelect(id)}
            >
              <Icon size={22} strokeWidth={isCurrent ? 2.25 : 1.75} aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
