import React from 'react';
import { ArrowRight, CheckCircle2, ExternalLink, PlusCircle } from 'lucide-react';
import { formatRiskCategory, HealthBadge, SeverityBadge } from '../components/Badge';
import { Card, KpiCard } from '../components/Card';
import {
  CompletionDonut,
  OverdueBucketsChart,
  RiskDistributionChart,
  StatusDistributionChart,
} from '../components/Charts';
import { openAtlassianUrl } from '../services/bridgeClient';
import type {
  FollowUpTaskDraft,
  ProjectAnalysisResult,
  RiskSeverity,
  ScreenId,
} from '../types/flowguard';

interface OverviewScreenProps {
  analysis: ProjectAnalysisResult;
  onNavigate: (screen: ScreenId, severityFilter?: RiskSeverity) => void;
  onCreateFollowUp: (draft: FollowUpTaskDraft) => void;
}

export const OverviewScreen: React.FC<OverviewScreenProps> = ({
  analysis,
  onNavigate,
  onCreateFollowUp,
}) => {
  const { health, project, recommendedActions, recentActivity } = analysis;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Health Hero Card */}
      <Card
        title={`${project.name} (${project.key}) — Delivery Health`}
        subtitle={
          project.leadName
            ? `Project Lead: ${project.leadName} • Deterministic rule-based assessment`
            : 'Deterministic rule-based assessment'
        }
        action={<HealthBadge status={health.overallStatus} />}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={{ fontSize: 36, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
              {health.healthScore === null ? 'N/A' : health.healthScore}
            </span>
            {health.healthScore !== null && (
              <span style={{ fontSize: 15, color: 'var(--fg-text-muted)', fontWeight: 600 }}>
                / 100
              </span>
            )}
          </div>
          <p style={{ margin: 0, flex: '1 1 360px', fontSize: 13, color: 'var(--fg-text-secondary)' }}>
            {health.scoreExplanation}
          </p>
        </div>
      </Card>

      {/* Project Health Summary KPIs */}
      <div className="fg-grid-kpi">
        <KpiCard
          label="Open Issues"
          value={health.openIssues}
          meta={`${health.totalIssues} total analyzed`}
          tone="neutral"
        />
        <KpiCard
          label="Completed Issues"
          value={health.completedIssues}
          meta={
            health.completionRatePercent === null
              ? 'No issues yet'
              : `${health.completionRatePercent}% completion rate`
          }
          tone="low"
        />
        <KpiCard
          label="Overdue Issues"
          value={health.overdueIssues}
          meta="Unresolved past due date"
          tone={health.overdueIssues > 0 ? 'critical' : 'low'}
        />
        <KpiCard
          label="Blocked Issues"
          value={health.blockedIssues}
          meta="Status or blocking link"
          tone={health.blockedIssues > 0 ? 'critical' : 'low'}
        />
        <KpiCard
          label="High-Priority Open"
          value={health.highPriorityUnresolvedIssues}
          meta={`${health.unassignedCriticalIssues} unassigned`}
          tone={health.highPriorityUnresolvedIssues > 0 ? 'medium' : 'low'}
        />
      </div>

      {/* Risk Summary Cards */}
      <div className="fg-grid-kpi">
        {(
          [
            { sev: 'critical', label: 'Critical Risks', count: health.riskCounts.critical, tone: 'critical' },
            { sev: 'high', label: 'High Risks', count: health.riskCounts.high, tone: 'high' },
            { sev: 'medium', label: 'Medium Risks', count: health.riskCounts.medium, tone: 'medium' },
            { sev: 'low', label: 'Low Risks', count: health.riskCounts.low, tone: 'low' },
          ] as const
        ).map((item) => (
          <button
            key={item.sev}
            type="button"
            onClick={() => onNavigate('risks', item.sev)}
            style={{
              textAlign: 'left',
              background: 'none',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
            }}
          >
            <KpiCard
              label={item.label}
              value={item.count}
              meta="Click to inspect in Risk Register"
              tone={item.count > 0 ? item.tone : 'neutral'}
            />
          </button>
        ))}
      </div>

      {/* Charts */}
      <div className="fg-grid-2">
        <Card title="Issue Status Distribution" subtitle="Current breakdown across Jira workflow statuses">
          <StatusDistributionChart items={health.statusDistribution} />
        </Card>
        <Card title="Risk Distribution" subtitle="Explainable risks grouped by severity">
          <RiskDistributionChart riskCounts={health.riskCounts} />
        </Card>
        <Card title="Work Completion Overview" subtitle="Resolved vs. remaining open work">
          <CompletionDonut
            completed={health.completedIssues}
            open={health.openIssues}
            ratePercent={health.completionRatePercent}
          />
        </Card>
        <Card title="Overdue Work Breakdown" subtitle="Age of current overdue issues">
          <OverdueBucketsChart
            buckets={health.overdueBuckets}
            note={health.historicalTrendNote}
          />
        </Card>
      </div>

      {/* Recommended Actions & Recent Activity */}
      <div className="fg-grid-2">
        <Card
          title="Recommended Next Actions"
          subtitle="Evidence-backed steps derived from detected risks"
          action={
            <button type="button" className="fg-btn fg-btn-sm" onClick={() => onNavigate('risks')}>
              <span>View All Risks</span>
              <ArrowRight size={13} />
            </button>
          }
        >
          {recommendedActions.length === 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--fg-risk-low)' }}>
              <CheckCircle2 size={18} />
              <span>No urgent actions flagged for {project.key}.</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {recommendedActions.map((act) => (
                <div
                  key={act.id}
                  style={{
                    padding: 12,
                    borderRadius: 'var(--fg-radius-md)',
                    border: '1px solid var(--fg-border)',
                    background: 'var(--fg-surface-muted)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <SeverityBadge severity={act.severity} />
                      <span className="fg-badge fg-badge-neutral">
                        {formatRiskCategory(act.category)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="fg-btn fg-btn-sm"
                      onClick={() => onCreateFollowUp(act.followUpDraft)}
                    >
                      <PlusCircle size={13} />
                      <span>Follow-up Task</span>
                    </button>
                  </div>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>{act.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--fg-text-secondary)' }}>
                    Evidence: {act.evidenceSummary}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Recent Project Activity" subtitle="Latest timestamps from accessible Jira & Confluence items">
          {recentActivity.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--fg-text-muted)' }}>
              No recent Jira or Confluence timestamps available for this project.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentActivity.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 10,
                    paddingBottom: 10,
                    borderBottom: '1px solid var(--fg-border)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--fg-text-muted)' }}>
                      {item.subtitle} • {new Date(item.timestamp).toLocaleDateString()}
                    </div>
                  </div>
                  {item.url && !item.url.startsWith('#demo-') && (
                    <button
                      type="button"
                      className="fg-btn fg-btn-sm"
                      onClick={() => void openAtlassianUrl(item.url)}
                      aria-label={`Open ${item.title}`}
                    >
                      <ExternalLink size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
