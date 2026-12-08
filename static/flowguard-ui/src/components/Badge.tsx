import React from 'react';
import type { HealthStatus, RiskCategory, RiskSeverity } from '../types/flowguard';

export function formatRiskCategory(category: RiskCategory): string {
  switch (category) {
    case 'overdue_work':
      return 'Overdue Work';
    case 'blocked_work':
      return 'Blocked Work';
    case 'aging_work':
      return 'Aging Unresolved';
    case 'high_priority_unresolved':
      return 'High Priority';
    case 'dependency_risk':
      return 'Dependency Risk';
    case 'unassigned_critical':
      return 'Unassigned Critical';
    case 'release_deadline_risk':
      return 'Release Deadline';
    case 'unresolved_decision':
      return 'Unresolved Decision';
  }
}

export const SeverityBadge: React.FC<{ severity: RiskSeverity }> = ({ severity }) => {
  const label = severity.charAt(0).toUpperCase() + severity.slice(1);
  return <span className={`fg-badge fg-badge-${severity}`}>{label}</span>;
};

export const HealthBadge: React.FC<{ status: HealthStatus }> = ({ status }) => {
  const map: Record<HealthStatus, { label: string; cls: string }> = {
    healthy: { label: 'Healthy', cls: 'fg-badge-low' },
    at_risk: { label: 'At Risk', cls: 'fg-badge-medium' },
    critical: { label: 'Critical Risk', cls: 'fg-badge-critical' },
    unknown: { label: 'Unavailable', cls: 'fg-badge-neutral' },
  };
  const cfg = map[status];
  return <span className={`fg-badge ${cfg.cls}`}>{cfg.label}</span>;
};
