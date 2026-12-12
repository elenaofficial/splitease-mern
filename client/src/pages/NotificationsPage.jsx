import { api } from '../api/client.js';
import { EmptyState, ErrorMessage, Loading } from '../components/ui.jsx';
import { useApp } from '../context/AppContext.jsx';
import { useApi } from '../hooks/useApi.js';

const ICONS = {
  EXPENSE_CREATED: '🧾',
  EXPENSE_UPDATED: '✏️',
  EXPENSE_DELETED: '🗑️',
  EXPENSE_SETTLED: '✅',
  PAYMENT_RECORDED: '💸',
  ADDED_TO_GROUP: '👥',
};

export function NotificationsPage() {
  const { currentUser, dataVersion, notifyChanged } = useApp();
  const notifications = useApi(() => api.getNotifications(currentUser.id), [currentUser.id, dataVersion]);

  async function markAll() {
    await api.markAllRead(currentUser.id);
    notifyChanged();
  }

  return (
    <section>
      <div className="page-header">
        <h1>Notifications</h1>
        {notifications.data?.unread > 0 && (
          <button className="btn" onClick={markAll}>
            Mark all as read
          </button>
        )}
      </div>
      <ErrorMessage error={notifications.error} onRetry={notifications.reload} />
      {notifications.loading && !notifications.data ? (
        <Loading />
      ) : notifications.data?.items.length === 0 ? (
        <EmptyState title="Nothing new">You'll be notified when someone adds, edits or deletes an expense with you.</EmptyState>
      ) : (
        <div className="card">
          <ul className="notification-list">
            {(notifications.data?.items ?? []).map((n) => (
              <li key={n.id} className={n.read ? '' : 'unread'}>
                <span className="notification-icon">{ICONS[n.type] ?? '•'}</span>
                <span>
                  {n.message}
                  <small className="muted">{new Date(n.createdAt).toLocaleString('en-IN')}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
