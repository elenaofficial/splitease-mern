import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { Avatar, ErrorMessage, Loading, Modal } from '../components/ui.jsx';
import { UserForm } from '../components/UserForm.jsx';
import { useApp } from '../context/AppContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatMoney } from '../utils/money.js';

export function FriendsPage() {
  const { users, currentUser, dataVersion } = useApp();
  const [adding, setAdding] = useState(false);
  const balances = useApi(() => api.getUserBalances(currentUser.id), [currentUser.id, dataVersion]);
  const byUser = new Map((balances.data?.balances ?? []).map((b) => [b.user.id, b.amount]));
  const friends = users.filter((u) => u.id !== currentUser.id);

  return (
    <section>
      <div className="page-header">
        <h1>Friends</h1>
        <button className="btn btn-primary" onClick={() => setAdding(true)}>
          Add a person
        </button>
      </div>
      <ErrorMessage error={balances.error} onRetry={balances.reload} />
      {balances.loading && !balances.data ? (
        <Loading />
      ) : (
        <div className="card">
          <ul className="balance-list">
            {friends.map((u) => {
              const amount = byUser.get(u.id) ?? 0;
              return (
                <li key={u.id}>
                  <Link to={`/friends/${u.id}`} className="balance-person">
                    <Avatar user={u} />
                    <span>
                      {u.name}
                      <small className="muted">{u.email}</small>
                    </span>
                  </Link>
                  <span className={amount > 0 ? 'positive' : amount < 0 ? 'negative' : 'muted'}>
                    {amount > 0 ? `owes you ${formatMoney(amount)}` : amount < 0 ? `you owe ${formatMoney(-amount)}` : 'settled up'}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {adding && (
        <Modal title="Add a person" onClose={() => setAdding(false)}>
          <UserForm onSaved={() => setAdding(false)} onCancel={() => setAdding(false)} />
        </Modal>
      )}
    </section>
  );
}
