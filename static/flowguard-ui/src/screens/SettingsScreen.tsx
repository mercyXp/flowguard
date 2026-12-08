import React, { useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { Card } from '../components/Card';
import { persistSettings } from '../services/bridgeClient';
import type {
  FlowGuardSettings,
  IntegrationStatus,
  JiraProject,
} from '../types/flowguard';

interface SettingsScreenProps {
  settings: FlowGuardSettings;
  storageMode: 'forge-kvs' | 'memory-fallback';
  projects: JiraProject[];
  integrationStatus?: IntegrationStatus;
  onSettingsSaved: (updated: FlowGuardSettings) => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  storageMode,
  projects,
  integrationStatus,
  onSettingsSaved,
}) => {
  const [agingDays, setAgingDays] = useState(String(settings.agingThresholdDays));
  const [releaseDays, setReleaseDays] = useState(String(settings.releaseWarningDays));
  const [highPriorities, setHighPriorities] = useState(settings.highPriorityNames.join(', '));
  const [blockedStatuses, setBlockedStatuses] = useState(settings.blockedStatusNames.join(', '));
  const [maxIssues, setMaxIssues] = useState(String(settings.maxIssuesToAnalyze));
  const [autoRefresh, setAutoRefresh] = useState(String(settings.autoRefreshMinutes));
  const [defaultProjectKey, setDefaultProjectKey] = useState(settings.defaultProjectKey);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrors([]);
    setSavedNotice(null);

    const payload: FlowGuardSettings = {
      agingThresholdDays: Number(agingDays),
      releaseWarningDays: Number(releaseDays),
      highPriorityNames: highPriorities
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      blockedStatusNames: blockedStatuses
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      maxIssuesToAnalyze: Number(maxIssues),
      autoRefreshMinutes: Number(autoRefresh),
      defaultProjectKey: defaultProjectKey.trim().toUpperCase(),
    };

    const result = await persistSettings(payload);
    setSaving(false);

    if (!result.saved) {
      setErrors(result.errors.length > 0 ? result.errors : ['Unable to save settings.']);
      return;
    }

    onSettingsSaved(result.settings);
    setSavedNotice(
      `Settings saved (${result.storageMode === 'forge-kvs' ? 'Forge KVS storage' : 'local session fallback'}). Re-analyzing project...`,
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card
        title="Risk Detection & Project Settings"
        subtitle="Configure deterministic thresholds used by the FlowGuard risk engine"
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="fg-grid-2">
            <div>
              <label htmlFor="set-aging" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Aging Work Threshold (Days)
              </label>
              <input
                id="set-aging"
                type="number"
                min={1}
                max={365}
                className="fg-input"
                value={agingDays}
                onChange={(e) => setAgingDays(e.target.value)}
                required
              />
              <small style={{ color: 'var(--fg-text-muted)' }}>Default: 14 days</small>
            </div>

            <div>
              <label htmlFor="set-release" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Release Warning Window (Days)
              </label>
              <input
                id="set-release"
                type="number"
                min={1}
                max={180}
                className="fg-input"
                value={releaseDays}
                onChange={(e) => setReleaseDays(e.target.value)}
                required
              />
              <small style={{ color: 'var(--fg-text-muted)' }}>Default: 14 days before version target date</small>
            </div>

            <div>
              <label htmlFor="set-priorities" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                High-Priority Issue Names
              </label>
              <input
                id="set-priorities"
                className="fg-input"
                value={highPriorities}
                onChange={(e) => setHighPriorities(e.target.value)}
                required
              />
              <small style={{ color: 'var(--fg-text-muted)' }}>Comma-separated (e.g., Highest, High, Critical)</small>
            </div>

            <div>
              <label htmlFor="set-blocked" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Blocked Status Names
              </label>
              <input
                id="set-blocked"
                className="fg-input"
                value={blockedStatuses}
                onChange={(e) => setBlockedStatuses(e.target.value)}
                required
              />
              <small style={{ color: 'var(--fg-text-muted)' }}>Comma-separated (e.g., Blocked, On Hold)</small>
            </div>

            <div>
              <label htmlFor="set-max-issues" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Max Issues to Analyze
              </label>
              <input
                id="set-max-issues"
                type="number"
                min={25}
                max={500}
                className="fg-input"
                value={maxIssues}
                onChange={(e) => setMaxIssues(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="set-refresh" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Auto-Refresh Interval
              </label>
              <select
                id="set-refresh"
                className="fg-select"
                value={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.value)}
              >
                <option value="0">Manual refresh only</option>
                <option value="5">Every 5 minutes</option>
                <option value="15">Every 15 minutes</option>
                <option value="30">Every 30 minutes</option>
              </select>
            </div>

            <div>
              <label htmlFor="set-default-project" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Default Project Key (Optional)
              </label>
              <select
                id="set-default-project"
                className="fg-select"
                value={defaultProjectKey}
                onChange={(e) => setDefaultProjectKey(e.target.value)}
              >
                <option value="">Auto-detect / First accessible project</option>
                {projects.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.key} — {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {errors.length > 0 && (
            <div className="fg-banner is-error" role="alert">
              <div>{errors.join(' ')}</div>
            </div>
          )}

          {savedNotice && (
            <div className="fg-banner is-live">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} />
                <span>{savedNotice}</span>
              </div>
            </div>
          )}

          <div>
            <button type="submit" className="fg-btn fg-btn-primary" disabled={saving}>
              <Save size={14} />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      </Card>

      <div className="fg-grid-2">
        <Card title="Integration & Data Availability Status">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
            <div>
              <strong>Jira Cloud: </strong>
              <span className={`fg-badge ${integrationStatus?.jira.connected ? 'fg-badge-low' : 'fg-badge-neutral'}`}>
                {integrationStatus?.jira.connected ? 'Connected' : 'Not Connected / Demo'}
              </span>
              <div style={{ color: 'var(--fg-text-secondary)', marginTop: 3 }}>
                {integrationStatus?.jira.message ?? 'Status unavailable.'}
              </div>
            </div>
            <div>
              <strong>Confluence Cloud: </strong>
              <span className={`fg-badge ${integrationStatus?.confluence.connected ? 'fg-badge-low' : 'fg-badge-medium'}`}>
                {integrationStatus?.confluence.connected ? 'Connected' : 'Unavailable'}
              </span>
              <div style={{ color: 'var(--fg-text-secondary)', marginTop: 3 }}>
                {integrationStatus?.confluence.message ?? 'Status unavailable.'}
              </div>
            </div>
            <div>
              <strong>Rovo Agent: </strong>
              <span className="fg-badge fg-badge-neutral">
                {integrationStatus?.rovo.agentKey ?? 'flowguard-delivery-agent'}
              </span>
              <div style={{ color: 'var(--fg-text-secondary)', marginTop: 3 }}>
                {integrationStatus?.rovo.note ?? 'Configured in manifest.yml.'}
              </div>
            </div>
          </div>
        </Card>

        <Card title="Application Information">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: 'var(--fg-text-secondary)' }}>
            <div><strong>Application:</strong> FlowGuard v1.0.0 (Codegeist 2026)</div>
            <div><strong>Runtime:</strong> Atlassian Forge Custom UI + Node.js 24.x</div>
            <div><strong>Settings Storage:</strong> {storageMode === 'forge-kvs' ? 'Atlassian Forge KVS (storage:app)' : 'Local session memory fallback'}</div>
            <div><strong>Permission Model:</strong> Strictly executes Jira and Confluence queries as the current signed-in user (<code>asUser()</code>) with least-privilege scopes.</div>
          </div>
        </Card>
      </div>
    </div>
  );
};
