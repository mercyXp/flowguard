import React, { useState } from 'react';
import { CheckCircle2, ExternalLink, X } from 'lucide-react';
import { openAtlassianUrl, submitFollowUpTask } from '../services/bridgeClient';
import type { CreateFollowUpTaskResult, DataSourceMode, FollowUpTaskDraft } from '../types/flowguard';

interface FollowUpModalProps {
  draft: FollowUpTaskDraft;
  mode: DataSourceMode;
  onClose: () => void;
}

export const FollowUpModal: React.FC<FollowUpModalProps> = ({ draft, mode, onClose }) => {
  const [summary, setSummary] = useState(draft.summary);
  const [description, setDescription] = useState(draft.description);
  const [issueTypeName, setIssueTypeName] = useState(draft.issueTypeName || 'Task');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateFollowUpTaskResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmed) {
      setError('Please check the confirmation box before creating the Jira issue.');
      return;
    }

    setSubmitting(true);
    setError(null);
    const response = await submitFollowUpTask({
      projectKey: draft.projectKey,
      summary,
      description,
      issueTypeName,
      sourceRiskId: draft.sourceRiskId,
      confirmed: true,
      mode,
    });
    setSubmitting(false);

    if (!response.ok || !response.result) {
      setError(response.error ?? 'Failed to create Jira follow-up task.');
      return;
    }
    setResult(response.result);
  };

  return (
    <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="fg-modal-title">
      <div className="fg-modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 id="fg-modal-title" style={{ margin: 0, fontSize: 17 }}>
            Create Follow-Up Jira Task
          </h2>
          <button type="button" className="fg-btn fg-btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={15} />
          </button>
        </div>

        {result ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              className="fg-banner is-live"
              style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 6 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <CheckCircle2 size={18} />
                <span>{result.message}</span>
              </div>
              {result.issueKey && (
                <div>
                  Issue Key: <strong>{result.issueKey}</strong>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              {result.browseUrl && result.dataSource === 'live' && (
                <button
                  type="button"
                  className="fg-btn"
                  onClick={() => void openAtlassianUrl(result.browseUrl!)}
                >
                  <ExternalLink size={14} />
                  <span>Open in Jira</span>
                </button>
              )}
              <button type="button" className="fg-btn fg-btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12, color: 'var(--fg-text-secondary)' }}>
              Target Project: <strong>{draft.projectKey}</strong>
              {mode === 'demo' && ' (Demonstration Mode — simulates issue creation without touching Jira)'}
            </div>

            <div>
              <label htmlFor="fg-task-summary" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Task Summary
              </label>
              <input
                id="fg-task-summary"
                className="fg-input"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                required
                minLength={4}
                maxLength={255}
              />
            </div>

            <div>
              <label htmlFor="fg-task-type" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Issue Type
              </label>
              <input
                id="fg-task-type"
                className="fg-input"
                value={issueTypeName}
                onChange={(e) => setIssueTypeName(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="fg-task-desc" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                Description
              </label>
              <textarea
                id="fg-task-desc"
                className="fg-textarea"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                minLength={10}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>
                I confirm creating this Jira {issueTypeName} in project <strong>{draft.projectKey}</strong>.
              </span>
            </label>

            {error && (
              <div className="fg-banner is-error" role="alert">
                {error}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button type="button" className="fg-btn" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="fg-btn fg-btn-primary"
                disabled={submitting || !confirmed}
              >
                {submitting ? 'Creating...' : 'Confirm & Create Task'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
