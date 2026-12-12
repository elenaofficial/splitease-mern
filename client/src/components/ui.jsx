import { useEffect, useId } from 'react';
import { formatMoney } from '../utils/money.js';

const PALETTE = ['#1a9e7a', '#5b6cf0', '#e0793b', '#c2477a', '#2c8fc9', '#8a5cd1', '#c9a227', '#4f8a3a'];

export function Avatar({ user, size = 32 }) {
  const name = user?.name ?? '?';
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const hash = [...(user?.id ?? name)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: size * 0.4, background: PALETTE[hash % PALETTE.length] }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

/** Coloured balance: green when you are owed, orange when you owe. */
export function Balance({ amount, currency, owedLabel = 'owes you', oweLabel = 'you owe' }) {
  if (!amount) return <span className="muted">settled up</span>;
  const positive = amount > 0;
  return (
    <span className={positive ? 'positive' : 'negative'}>
      <small>{positive ? owedLabel : oweLabel}</small> {formatMoney(Math.abs(amount), currency)}
    </span>
  );
}

export function ErrorMessage({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="error-box" role="alert">
      <span>{error.message ?? String(error)}</span>
      {onRetry && (
        <button type="button" className="btn btn-small" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function Loading({ label = 'Loading…' }) {
  return <div className="loading">{label}</div>;
}

export function EmptyState({ title, children }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <div>{children}</div>}
    </div>
  );
}

export function Modal({ title, onClose, children, wide = false }) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, error, children, hint }) {
  return (
    <label className={`field ${error ? 'field-invalid' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function formatDate(value) {
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
