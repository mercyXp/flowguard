import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  LayoutDashboard,
  MessageSquareText,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ScreenId } from '../types/flowguard';

interface SidebarProps {
  activeScreen: ScreenId;
  onSelectScreen: (screen: ScreenId) => void;
  riskCount: number;
  docsCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeScreen,
  onSelectScreen,
  riskCount,
  docsCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const items: Array<{
    id: ScreenId;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    { id: 'overview', label: 'Project Overview', icon: <LayoutDashboard size={17} /> },
    {
      id: 'risks',
      label: 'Delivery Risks',
      icon: <AlertTriangle size={17} />,
      count: riskCount,
    },
    {
      id: 'context',
      label: 'Project Context',
      icon: <BookOpen size={17} />,
      count: docsCount,
    },
    { id: 'assistant', label: 'Delivery Assistant', icon: <MessageSquareText size={17} /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={17} /> },
  ];

  return (
    <aside className={`fg-sidebar ${mobileOpen ? 'is-open' : ''}`} aria-label="FlowGuard Navigation">
      <div className="fg-brand" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="fg-brand-mark" aria-hidden="true">
            <ShieldCheck size={19} />
          </div>
          <div>
            <div className="fg-brand-name">FlowGuard</div>
            <div className="fg-brand-sub">Delivery Risk Assistant</div>
          </div>
        </div>
        {mobileOpen && (
          <button
            type="button"
            className="fg-btn fg-btn-sm"
            onClick={onCloseMobile}
            aria-label="Close menu"
            style={{ background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
          >
            <X size={15} />
          </button>
        )}
      </div>

      <nav className="fg-nav">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`fg-nav-btn ${activeScreen === item.id ? 'is-active' : ''}`}
            onClick={() => {
              onSelectScreen(item.id);
              onCloseMobile();
            }}
          >
            <span className="fg-nav-left">
              {item.icon}
              <span>{item.label}</span>
            </span>
            {typeof item.count === 'number' && (
              <span className="fg-nav-count">{item.count}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="fg-sidebar-footer">
        <div style={{ fontWeight: 600, color: '#e2e8f0', marginBottom: 4 }}>
          Explainable Rules
        </div>
        <div>
          Every FlowGuard risk cites exact Jira issues, dates, links, or Confluence evidence.
        </div>
      </div>
    </aside>
  );
};
