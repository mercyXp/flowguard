import React from 'react';
import { AlertCircle, Inbox, Loader2 } from 'lucide-react';

export const LoadingState: React.FC<{ message?: string }> = ({
  message = 'Loading project delivery signals...',
}) => (
  <div className="fg-card" style={{ textAlign: 'center', padding: '44px 20px' }} role="status">
    <Loader2 size={28} style={{ color: 'var(--fg-accent)', animation: 'spin 1s linear infinite' }} />
    <p style={{ margin: '10px 0 0', fontWeight: 600 }}>{message}</p>
    <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="fg-card" style={{ textAlign: 'center', padding: '40px 24px' }}>
    <Inbox size={28} style={{ color: 'var(--fg-text-muted)' }} />
    <h3 style={{ margin: '10px 0 6px', fontSize: 16 }}>{title}</h3>
    <p style={{ margin: '0 auto 14px', maxWidth: 520, color: 'var(--fg-text-secondary)' }}>
      {description}
    </p>
    {action}
  </div>
);

export const ErrorBanner: React.FC<{
  title?: string;
  message: string;
  action?: React.ReactNode;
}> = ({ title = 'Unable to load live data', message, action }) => (
  <div className="fg-banner is-error" role="alert">
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
      <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
      <div>
        <strong>{title}: </strong>
        <span>{message}</span>
      </div>
    </div>
    {action && <div>{action}</div>}
  </div>
);
