import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ExternalLink, Search } from 'lucide-react';
import { Card } from '../components/Card';
import { EmptyState } from '../components/StatusStates';
import { openAtlassianUrl, searchConfluenceContext } from '../services/bridgeClient';
import type { ConfluenceDocument, ProjectAnalysisResult } from '../types/flowguard';

interface ContextScreenProps {
  analysis: ProjectAnalysisResult;
}

function categoryLabel(cat: ConfluenceDocument['category']): string {
  switch (cat) {
    case 'requirement':
      return 'Requirement / PRD';
    case 'technical_decision':
      return 'Technical Decision';
    case 'release_plan':
      return 'Release Plan';
    case 'risk_note':
      return 'Risk / Incident';
    case 'general':
      return 'Project Documentation';
  }
}

function decisionBadge(status: ConfluenceDocument['decisionStatus']) {
  switch (status) {
    case 'unresolved':
      return <span className="fg-badge fg-badge-high">Unresolved Decision</span>;
    case 'resolved':
      return <span className="fg-badge fg-badge-low">Decision Approved</span>;
    case 'mentioned_only':
      return <span className="fg-badge fg-badge-neutral">Decision Mentioned</span>;
    case 'none':
      return null;
  }
}

export const ContextScreen: React.FC<ContextScreenProps> = ({ analysis }) => {
  const [docs, setDocs] = useState<ConfluenceDocument[]>(analysis.confluenceDocs);
  const [statusMsg, setStatusMsg] = useState<string>(analysis.integrationStatus.confluence.message);
  const [connected, setConnected] = useState<boolean>(analysis.integrationStatus.confluence.connected);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setDocs(analysis.confluenceDocs);
    setStatusMsg(analysis.integrationStatus.confluence.message);
    setConnected(analysis.integrationStatus.confluence.connected);
  }, [analysis]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    const res = await searchConfluenceContext(
      analysis.project.key,
      analysis.project.name,
      query,
      analysis.dataSource,
    );
    setSearching(false);
    setConnected(res.connected);
    setDocs(res.docs);
    setStatusMsg(res.message);
  };

  const visibleDocs = useMemo(() => {
    return docs.filter((d) => {
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;
      return true;
    });
  }, [docs, categoryFilter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {!connected && (
        <div className="fg-banner is-demo">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertTriangle size={18} />
            <div>
              <strong>Confluence Context Unavailable: </strong>
              <span>{statusMsg}</span>
            </div>
          </div>
        </div>
      )}

      <Card
        title={`Project Context & Knowledge — ${analysis.project.key}`}
        subtitle="Permission-aware Confluence pages matching project requirements, technical decisions, and release plans"
      >
        <form
          onSubmit={handleSearch}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}
        >
          <div style={{ position: 'relative', flex: '1 1 260px' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, top: 11, color: 'var(--fg-text-muted)' }}
            />
            <input
              className="fg-input"
              style={{ paddingLeft: 30 }}
              placeholder="Search Confluence pages by keyword, ADR, release, or issue key..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            className="fg-select"
            style={{ width: 200 }}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter documents by category"
          >
            <option value="all">All Document Types</option>
            <option value="technical_decision">Technical Decisions</option>
            <option value="release_plan">Release Plans</option>
            <option value="requirement">Requirements</option>
            <option value="risk_note">Risk Notes</option>
            <option value="general">General Docs</option>
          </select>

          <button type="submit" className="fg-btn fg-btn-primary" disabled={searching}>
            {searching ? 'Searching...' : 'Search Confluence'}
          </button>
        </form>
      </Card>

      {visibleDocs.length === 0 ? (
        <EmptyState
          title="No accessible Confluence documents found"
          description={statusMsg}
        />
      ) : (
        <div className="fg-grid-2">
          {visibleDocs.map((doc) => (
            <Card
              key={doc.id}
              title={doc.title}
              subtitle={`${doc.spaceName || doc.spaceKey || 'Confluence'}${doc.lastUpdated ? ` • Updated ${new Date(doc.lastUpdated).toLocaleDateString()}` : ''}`}
              action={
                doc.url && !doc.url.startsWith('#demo-') ? (
                  <button
                    type="button"
                    className="fg-btn fg-btn-sm"
                    onClick={() => void openAtlassianUrl(doc.url)}
                  >
                    <ExternalLink size={13} />
                    <span>Open</span>
                  </button>
                ) : (
                  <span className="fg-badge fg-badge-neutral">Demo Page</span>
                )
              }
            >
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                <span className="fg-badge fg-badge-neutral">{categoryLabel(doc.category)}</span>
                {decisionBadge(doc.decisionStatus)}
              </div>

              <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--fg-text-secondary)' }}>
                {doc.excerpt}
              </p>

              {doc.decisionEvidence && (
                <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--fg-text-muted)' }}>
                  <strong>Decision check:</strong> {doc.decisionEvidence}
                </p>
              )}

              {doc.linkedIssueKeys.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-text-muted)' }}>
                    Linked Issues:
                  </span>
                  {doc.linkedIssueKeys.map((key) => (
                    <button
                      key={key}
                      type="button"
                      className="fg-issue-chip"
                      onClick={() => void openAtlassianUrl(`/browse/${key}`)}
                    >
                      {key}
                    </button>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
