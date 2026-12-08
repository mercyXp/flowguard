import React from 'react';
import { Menu, RefreshCw } from 'lucide-react';
import type { DataSourceMode, JiraProject } from '../types/flowguard';

interface HeaderProps {
  projects: JiraProject[];
  selectedProjectKey: string;
  onSelectProject: (key: string) => void;
  dataSourceMode: DataSourceMode;
  onToggleMode: (mode: DataSourceMode) => void;
  lastUpdated: string | null;
  loading: boolean;
  onRefresh: () => void;
  onOpenMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  projects,
  selectedProjectKey,
  onSelectProject,
  dataSourceMode,
  onToggleMode,
  lastUpdated,
  loading,
  onRefresh,
  onOpenMobileMenu,
}) => {
  const formattedTime = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '—';

  return (
    <header className="fg-header">
      <div className="fg-header-left">
        <button
          type="button"
          className="fg-mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={18} />
        </button>

        <div>
          <label
            htmlFor="fg-project-select"
            style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--fg-text-muted)', textTransform: 'uppercase' }}
          >
            Jira Project
          </label>
          <select
            id="fg-project-select"
            className="fg-select"
            style={{ minWidth: 230 }}
            value={selectedProjectKey}
            onChange={(e) => onSelectProject(e.target.value)}
            disabled={projects.length === 0 || loading}
          >
            {projects.length === 0 ? (
              <option value="">No project selected</option>
            ) : (
              projects.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.key} — {p.name}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      <div className="fg-header-right">
        <div
          role="group"
          aria-label="Data source mode"
          style={{
            display: 'inline-flex',
            border: '1px solid var(--fg-border-strong)',
            borderRadius: 'var(--fg-radius-sm)',
            overflow: 'hidden',
          }}
        >
          <button
            type="button"
            className="fg-btn fg-btn-sm"
            style={{
              border: 'none',
              borderRadius: 0,
              background: dataSourceMode === 'live' ? 'var(--fg-accent)' : 'var(--fg-surface)',
              color: dataSourceMode === 'live' ? '#fff' : 'var(--fg-text)',
            }}
            onClick={() => onToggleMode('live')}
          >
            Live Jira
          </button>
          <button
            type="button"
            className="fg-btn fg-btn-sm"
            style={{
              border: 'none',
              borderRadius: 0,
              background: dataSourceMode === 'demo' ? '#b45309' : 'var(--fg-surface)',
              color: dataSourceMode === 'demo' ? '#fff' : 'var(--fg-text)',
            }}
            onClick={() => onToggleMode('demo')}
          >
            Demo Data
          </button>
        </div>

        <span style={{ fontSize: 12, color: 'var(--fg-text-muted)' }}>
          Updated: <strong>{formattedTime}</strong>
        </span>

        <button
          type="button"
          className="fg-btn"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw size={14} />
          <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>
    </header>
  );
};
