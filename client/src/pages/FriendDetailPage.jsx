import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { ExpenseList } from '../components/ExpenseList.jsx';
import { SettleUpForm } from '../components/SettleUpForm.jsx';
import { Avatar, ErrorMessage, Loading, Modal } from '../components/ui.jsx';
import { useApp } from '../context/AppContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatMoney } from '../utils/money.js';

/** "List all expenses with a specific friend" from the design, plus the running balance. */
export function FriendDetailPage() {
  const { id } = useParams();
  const { currentUser, dataVersion } = useApp();
  const [settling, setSettling] = useState(false);

  const friend = useApi(() => api.getUser(id), [id]);
  const balances = useApi(() => api.getUserBalances(currentUser.id), [currentUser.id, dataVersion]);
  const expenses = useApi(() => api.getUserExpenses(currentUser.id, { with: id, limit: 200 }), [currentUser.id, id, dataVersion]);
  const groups = useApi(() => api.getUserGroups(currentUser.id), [currentUser.id, dataVersion]);

  if (friend.error) return <ErrorMessage error={friend.error} />;
  if (!friend.data) return <Loading />;
  if (friend.data.id === currentUser.id) return <ErrorMessage error={new Error('This is you! Pick a friend instead.')} />;

  const amount = balances.data?.balances.find((b) => b.user.id === id)?.amount ?? 0;

  return (
    <section>
      <div className="page-header">
        <div className="balance-person">
          <Avatar user={friend.data} size={48} />
          <div>
            <h1>{friend.data.name}</h1>
            <span className={amount > 0 ? 'positive' : amount < 0 ? 'negative' : 'muted'}>
              {amount > 0
                ? `${friend.data.name} owes you ${formatMoney(amount)}`
                : amount < 0
                  ? `You owe ${friend.data.name} ${formatMoney(-amount)}`
                  : 'You are all settled up'}
            </span>
          </div>
        </div>
        <button className="btn btn-accent" onClick={() => setSettling(true)}>
          Settle up
        </button>
      </div>

      <ErrorMessage error={expenses.error} onRetry={expenses.reload} />
      <div className="card">
        <h2>Shared expenses</h2>
        {expenses.data ? (
          <ExpenseList expenses={expenses.data.items} groups={groups.data ?? []} emptyText="No shared expenses yet." />
        ) : (
          <Loading />
        )}
      </div>

      {settling && (
        <Modal title="Settle up" onClose={() => setSettling(false)}>
          <SettleUpForm
            people={[currentUser, friend.data]}
            from={amount > 0 ? id : currentUser.id}
            to={amount > 0 ? currentUser.id : id}
            amount={Math.abs(amount) || undefined}
            onSaved={() => setSettling(false)}
            onCancel={() => setSettling(false)}
          />
        </Modal>
      )}
    </section>
  );
}
