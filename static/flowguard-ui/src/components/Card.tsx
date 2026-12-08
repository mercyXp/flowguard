import React from 'react';

export const Card: React.FC<{
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, action, children, className = '' }) => (
  <section className={`fg-card ${className}`.trim()}>
    {(title || action) && (
      <div className="fg-card-header">
        <div>
          {title && <h2 className="fg-card-title">{title}</h2>}
          {subtitle && <p className="fg-card-subtitle">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
    )}
    {children}
  </section>
);

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  meta?: string;
  tone?: 'critical' | 'high' | 'medium' | 'low' | 'neutral';
}> = ({ label, value, meta, tone = 'neutral' }) => {
  const colorMap: Record<string, string> = {
    critical: 'var(--fg-risk-critical)',
    high: 'var(--fg-risk-high)',
    medium: 'var(--fg-risk-medium)',
    low: 'var(--fg-risk-low)',
    neutral: 'var(--fg-text)',
  };

  return (
    <div className="fg-card" style={{ padding: '16px 18px' }}>
      <div className="fg-kpi-label">{label}</div>
      <div className="fg-kpi-value" style={{ color: colorMap[tone] }}>
        {value}
      </div>
      {meta && <div className="fg-kpi-meta">{meta}</div>}
    </div>
  );
};
