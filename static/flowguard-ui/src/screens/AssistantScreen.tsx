import React, { useState } from 'react';
import { Bot, ExternalLink, Send, Sparkles } from 'lucide-react';
import { Card } from '../components/Card';
import { askAssistant, openAtlassianUrl } from '../services/bridgeClient';
import type { AssistantResponse, ProjectAnalysisResult } from '../types/flowguard';

interface AssistantScreenProps {
  analysis: ProjectAnalysisResult;
}

const SUGGESTED_QUESTIONS = [
  'What is putting this project at risk?',
  'Which issues should we resolve first?',
  'What is blocking delivery?',
  'Which overdue tasks are most important?',
  'What decisions could delay the release?',
  'What should the team do today?',
];

export const AssistantScreen: React.FC<AssistantScreenProps> = ({ analysis }) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AssistantResponse[]>([]);

  const submitQuestion = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    const res = await askAssistant(
      analysis.project.key,
      trimmed,
      analysis.dataSource,
      analysis,
    );
    setLoading(false);

    if (!res.ok || !res.response) {
      setError(res.error ?? 'Assistant could not answer at this moment.');
      return;
    }

    setHistory((prev) => [...prev, res.response!]);
    setQuestion('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="fg-banner" style={{ background: '#eff6ff', borderColor: '#bfdbfe', color: '#1e3a8a' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Sparkles size={18} />
          <div>
            <strong>Rovo + Grounded Delivery Assistant: </strong>
            <span>
              {analysis.integrationStatus.rovo.note} Answers below are synthesized strictly from
              verified Jira & Confluence evidence for <strong>{analysis.project.key}</strong>.
            </span>
          </div>
        </div>
      </div>

      <Card
        title="Ask FlowGuard Delivery Assistant"
        subtitle="Select a suggested question or ask about a specific issue key, blocker, or release risk"
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              className="fg-btn fg-btn-sm"
              disabled={loading}
              onClick={() => void submitQuestion(q)}
            >
              {q}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          style={{ display: 'flex', gap: 10 }}
        >
          <input
            className="fg-input"
            placeholder="Ask a delivery question (e.g., What is blocking CORE-101?)..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={loading}
          />
          <button type="submit" className="fg-btn fg-btn-primary" disabled={loading || !question.trim()}>
            <Send size={14} />
            <span>{loading ? 'Analyzing...' : 'Ask'}</span>
          </button>
        </form>

        {error && (
          <div className="fg-banner is-error" style={{ marginTop: 12 }}>
            {error}
          </div>
        )}
      </Card>

      {history.length === 0 ? (
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--fg-text-secondary)' }}>
            <Bot size={22} style={{ color: 'var(--fg-accent)' }} />
            <div>
              Ask any question above to inspect verified delivery risks, open blockers, Confluence
              decisions, and explicit data gaps for <strong>{analysis.project.key}</strong>.
            </div>
          </div>
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[...history].reverse().map((item, idx) => (
            <Card key={`${item.generatedAt}-${idx}`}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--fg-accent)', marginBottom: 6 }}>
                Q: {item.question}
              </div>
              <p style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 600 }}>{item.answer}</p>

              <div className="fg-grid-2" style={{ marginBottom: 14 }}>
                <div
                  style={{
                    background: 'var(--fg-surface-muted)',
                    border: '1px solid var(--fg-border)',
                    borderRadius: 'var(--fg-radius-sm)',
                    padding: 12,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 6 }}>
                    Verified Facts
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                    {item.verifiedFacts.map((fact, fIdx) => (
                      <li key={fIdx} style={{ marginBottom: 4 }}>
                        {fact}
                      </li>
                    ))}
                  </ul>
                </div>

                <div
                  style={{
                    background: 'var(--fg-surface-muted)',
                    border: '1px solid var(--fg-border)',
                    borderRadius: 'var(--fg-radius-sm)',
                    padding: 12,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 6 }}>
                    Recommended Next Steps
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                    {item.recommendedNextSteps.map((step, sIdx) => (
                      <li key={sIdx} style={{ marginBottom: 4 }}>
                        {step}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {item.unknownsOrAssumptions.length > 0 && (
                <div
                  style={{
                    background: 'var(--fg-risk-medium-bg)',
                    border: '1px solid var(--fg-risk-medium-border)',
                    borderRadius: 'var(--fg-radius-sm)',
                    padding: '10px 12px',
                    marginBottom: 12,
                    fontSize: 12,
                    color: '#92400e',
                  }}
                >
                  <strong>Data Gaps & Assumptions:</strong>
                  <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                    {item.unknownsOrAssumptions.map((u, uIdx) => (
                      <li key={uIdx}>{u}</li>
                    ))}
                  </ul>
                </div>
              )}

              {item.citations.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-text-muted)' }}>
                    Sources:
                  </span>
                  {item.citations.map((c, cIdx) => (
                    <button
                      key={`${c.label}-${cIdx}`}
                      type="button"
                      className="fg-issue-chip"
                      onClick={() => c.url && void openAtlassianUrl(c.url)}
                      title={c.title}
                    >
                      <span>{c.label}</span>
                      {c.url && !c.url.startsWith('#demo-') && <ExternalLink size={11} />}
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
