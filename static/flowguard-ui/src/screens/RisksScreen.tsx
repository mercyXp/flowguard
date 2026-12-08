import React, { useMemo, useState } from 'react';
import { ExternalLink, FileText, PlusCircle, Search } from 'lucide-react';
import { formatRiskCategory, SeverityBadge } from '../components/Badge';
import { Card } from '../components/Card';
import { EmptyState } from '../components/StatusStates';
import { openAtlassianUrl } from '../services/bridgeClient';
import type {
  DeliveryRisk,
  FollowUpTaskDraft,
  ProjectAnalysisResult,
  RiskCategory,
  RiskSeverity,
} from '../types/flowguard';

interface RisksScreenProps {
  analysis: ProjectAnalysisResult;
  initialSeverityFilter?: RiskSeverity | 'all';
  onCreateFollowUp: (draft: FollowUpTaskDraft) => void;
}

const SEVERITY_RANK: Record<RiskSeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export const RisksScreen: React.FC<RisksScreenProps> = ({
  analysis,
  initialSeverityFilter = 'all',
  onCreateFollowUp,
}) => {
  const [severityFilter, setSeverityFilter] = useState<string>(initialSeverityFilter);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'severity' | 'category' | 'title'>('severity');

  const issueStatuses = useMemo(() => {
    const set = new Set<string>();
    for (const r of analysis.risks) {
      for (const i of r.affectedIssues) {
        set.add(i.statusName);
      }
    }
    return Array.from(set).sort();
  }, [analysis.risks]);

  const assignees = useMemo(() => {
    const set = new Set<string>();
    let hasUnassigned = false;
    for (const r of analysis.risks) {
      for (const i of r.affectedIssues) {
        if (i.assigneeName) {
          set.add(i.assigneeName);
        } else {
          hasUnassigned = true;
        }
      }
    }
    const list = Array.from(set).sort();
    if (hasUnassigned) list.unshift('Unassigned');
    return list;
  }, [analysis.risks]);

  const filteredRisks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = analysis.risks.filter((risk: DeliveryRisk) => {
      if (severityFilter !== 'all' && risk.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && risk.category !== categoryFilter) return false;
      if (
        statusFilter !== 'all' &&
        !risk.affectedIssues.some((i) => i.statusName === statusFilter)
      ) {
        return false;
      }
      if (assigneeFilter !== 'all') {
        const matchesAssignee = risk.affectedIssues.some((i) =>
          assigneeFilter === 'Unassigned'
            ? !i.assigneeName
            : i.assigneeName === assigneeFilter,
        );
        if (!matchesAssignee) return false;
      }
      if (q) {
        const haystack = [
          risk.title,
          risk.description,
          risk.whyDetected,
          ...risk.affectedIssues.map((i) => `${i.key} ${i.summary}`),
          ...risk.confluenceRefs.map((c) => c.title),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'severity') {
        return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
      }
      if (sortBy === 'category') {
        return formatRiskCategory(a.category).localeCompare(formatRiskCategory(b.category));
      }
      return a.title.localeCompare(b.title);
    });
  }, [analysis.risks, severityFilter, categoryFilter, statusFilter, assigneeFilter, searchQuery, sortBy]);

  const categories: RiskCategory[] = [
    'overdue_work',
    'blocked_work',
    'aging_work',
    'high_priority_unresolved',
    'dependency_risk',
    'unassigned_critical',
    'release_deadline_risk',
    'unresolved_decision',
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card
        title={`Delivery Risk Register — ${analysis.project.key}`}
        subtitle={`${filteredRisks.length} of ${analysis.risks.length} explainable risk(s) shown`}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
            gap: 10,
          }}
        >
          <div style={{ position: 'relative' }}>
            <label htmlFor="risk-search" style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-text-muted)' }}>
              Search Issue or Risk
            </label>
            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                style={{ position: 'absolute', left: 10, top: 11, color: 'var(--fg-text-muted)' }}
              />
              <input
                id="risk-search"
                className="fg-input"
                style={{ paddingLeft: 30 }}
                placeholder="Key, title, reason..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="risk-severity" style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-text-muted)' }}>
              Severity
            </label>
            <select
              id="risk-severity"
              className="fg-select"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div>
            <label htmlFor="risk-category" style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-text-muted)' }}>
              Category
            </label>
            <select
              id="risk-category"
              className="fg-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {formatRiskCategory(cat)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="risk-status" style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-text-muted)' }}>
              Issue Status
            </label>
            <select
              id="risk-status"
              className="fg-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              {issueStatuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="risk-assignee" style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-text-muted)' }}>
              Assignee
            </label>
            <select
              id="risk-assignee"
              className="fg-select"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
            >
              <option value="all">All Assignees</option>
              {assignees.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="risk-sort" style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-text-muted)' }}>
              Sort By
            </label>
            <select
              id="risk-sort"
              className="fg-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'severity' | 'category' | 'title')}
            >
              <option value="severity">Severity (Highest first)</option>
              <option value="category">Risk Category</option>
              <option value="title">Title (A–Z)</option>
            </select>
          </div>
        </div>
      </Card>

      {filteredRisks.length === 0 ? (
        <EmptyState
          title="No matching delivery risks"
          description={
            analysis.risks.length === 0
              ? `No risk rules were triggered for ${analysis.project.key}.`
              : 'No risks matched your current filters. Clear filters to view all risks.'
          }
          action={
            analysis.risks.length > 0 ? (
              <button
                type="button"
                className="fg-btn"
                onClick={() => {
                  setSeverityFilter('all');
                  setCategoryFilter('all');
                  setStatusFilter('all');
                  setAssigneeFilter('all');
                  setSearchQuery('');
                }}
              >
                Reset Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredRisks.map((risk) => (
            <article key={risk.id} className="fg-card">
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 12,
                  marginBottom: 10,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                    <SeverityBadge severity={risk.severity} />
                    <span className="fg-badge fg-badge-neutral">
                      {formatRiskCategory(risk.category)}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--fg-text-muted)' }}>
                      Detected: {new Date(risk.detectedAt).toLocaleString()}
                    </span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>{risk.title}</h3>
                </div>

                <button
                  type="button"
                  className="fg-btn fg-btn-primary fg-btn-sm"
                  onClick={() => onCreateFollowUp(risk.followUpDraft)}
                >
                  <PlusCircle size={14} />
                  <span>Create Follow-Up Task</span>
                </button>
              </div>

              <p style={{ margin: '0 0 10px', color: 'var(--fg-text-secondary)' }}>
                {risk.description}
              </p>

              <div
                style={{
                  background: 'var(--fg-surface-muted)',
                  border: '1px solid var(--fg-border)',
                  borderRadius: 'var(--fg-radius-sm)',
                  padding: '10px 12px',
                  marginBottom: 12,
                  fontSize: 13,
                }}
              >
                <div>
                  <strong>Why detected: </strong>
                  {risk.whyDetected}
                </div>
                <div style={{ marginTop: 6 }}>
                  <strong>Suggested next step: </strong>
                  {risk.suggestedAction}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
                {risk.affectedIssues.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-text-muted)' }}>
                      Jira Issues:
                    </span>
                    {risk.affectedIssues.map((issue) => (
                      <button
                        key={issue.key}
                        type="button"
                        className="fg-issue-chip"
                        onClick={() => void openAtlassianUrl(issue.browseUrl)}
                        title={`${issue.summary} (${issue.statusName})`}
                      >
                        <span>{issue.key}</span>
                        <ExternalLink size={11} />
                      </button>
                    ))}
                  </div>
                )}

                {risk.confluenceRefs.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-text-muted)' }}>
                      Confluence:
                    </span>
                    {risk.confluenceRefs.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        className="fg-btn fg-btn-sm"
                        onClick={() => void openAtlassianUrl(doc.url)}
                      >
                        <FileText size={12} />
                        <span>{doc.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
