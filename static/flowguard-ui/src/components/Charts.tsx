import React from 'react';
import type { OverdueBucketItem, ProjectHealthSummary, StatusDistributionItem } from '../types/flowguard';

export const StatusDistributionChart: React.FC<{ items: StatusDistributionItem[] }> = ({
  items,
}) => {
  if (items.length === 0) {
    return <p style={{ color: 'var(--fg-text-muted)', margin: 0 }}>No issue status data available.</p>;
  }
  const total = items.reduce((sum, item) => sum + item.count, 0) || 1;
  const colorByCat: Record<StatusDistributionItem['category'], string> = {
    new: '#64748b',
    indeterminate: '#2563eb',
    done: '#059669',
    unknown: '#94a3b8',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {items.map((item) => {
        const pct = Math.round((item.count / total) * 100);
        return (
          <div key={item.name}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
              <span style={{ fontWeight: 500 }}>{item.name}</span>
              <span style={{ color: 'var(--fg-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                {item.count} ({pct}%)
              </span>
            </div>
            <div style={{ height: 9, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  background: colorByCat[item.category],
                  borderRadius: 999,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const RiskDistributionChart: React.FC<{
  riskCounts: ProjectHealthSummary['riskCounts'];
}> = ({ riskCounts }) => {
  const rows = [
    { label: 'Critical', count: riskCounts.critical, color: 'var(--fg-risk-critical)' },
    { label: 'High', count: riskCounts.high, color: 'var(--fg-risk-high)' },
    { label: 'Medium', count: riskCounts.medium, color: 'var(--fg-risk-medium)' },
    { label: 'Low', count: riskCounts.low, color: 'var(--fg-risk-low)' },
  ];
  const max = Math.max(...rows.map((r) => r.count), 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.map((row) => (
        <div key={row.label}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
            <span style={{ fontWeight: 500 }}>{row.label}</span>
            <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{row.count}</span>
          </div>
          <div style={{ height: 9, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.round((row.count / max) * 100)}%`,
                height: '100%',
                background: row.color,
                borderRadius: 999,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

export const CompletionDonut: React.FC<{
  completed: number;
  open: number;
  ratePercent: number | null;
}> = ({ completed, open, ratePercent }) => {
  const pct = ratePercent ?? 0;
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
      <svg width="104" height="104" viewBox="0 0 104 104" aria-label="Work completion chart">
        <circle
          cx="52"
          cy="52"
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="12"
        />
        <circle
          cx="52"
          cy="52"
          r={radius}
          fill="none"
          stroke="var(--fg-risk-low)"
          strokeWidth="12"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform="rotate(-90 52 52)"
        />
        <text
          x="52"
          y="56"
          textAnchor="middle"
          fontSize="18"
          fontWeight="700"
          fill="#0f172a"
        >
          {ratePercent === null ? 'N/A' : `${pct}%`}
        </text>
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
        <div>
          <strong style={{ color: 'var(--fg-risk-low)' }}>{completed}</strong> completed issues
        </div>
        <div>
          <strong style={{ color: 'var(--fg-text)' }}>{open}</strong> open issues remaining
        </div>
        <div style={{ fontSize: 12, color: 'var(--fg-text-muted)' }}>
          Computed directly from Jira issue resolution status.
        </div>
      </div>
    </div>
  );
};

export const OverdueBucketsChart: React.FC<{
  buckets: OverdueBucketItem[];
  note: string;
}> = ({ buckets, note }) => {
  const max = Math.max(...buckets.map((b) => b.count), 1);

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, alignItems: 'end', height: 112, paddingTop: 10 }}>
        {buckets.map((bucket) => {
          const barHeight = bucket.count === 0 ? 4 : Math.max(16, Math.round((bucket.count / max) * 76));
          return (
            <div key={bucket.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
              <span style={{ fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                {bucket.count}
              </span>
              <div
                style={{
                  width: '100%',
                  maxWidth: 44,
                  height: barHeight,
                  borderRadius: '6px 6px 2px 2px',
                  background: bucket.count > 0 ? 'var(--fg-risk-critical)' : '#e2e8f0',
                }}
              />
              <span style={{ fontSize: 11, color: 'var(--fg-text-muted)' }}>{bucket.label}</span>
            </div>
          );
        })}
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--fg-text-muted)' }}>{note}</p>
    </div>
  );
};
