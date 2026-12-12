import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { ExpenseForm } from '../components/ExpenseForm.jsx';
import { SettleUpForm } from '../components/SettleUpForm.jsx';
import { Avatar, EmptyState, ErrorMessage, Loading, Modal } from '../components/ui.jsx';
import { useApp } from '../context/AppContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatMoney } from '../utils/money.js';

export function DashboardPage() {
  const { currentUser, users, dataVersion } = useApp();
  const [modal, setModal] = useState(null);
  const balances = useApi(() => api.getUserBalances(currentUser.id), [currentUser.id, dataVersion]);
  const groups = useApi(() => api.getUserGroups(currentUser.id), [currentUser.id, dataVersion]);

  const list = balances.data?.balances ?? [];
  const owesYou = list.filter((b) => b.amount > 0);
  const youOwe = list.filter((b) => b.amount < 0);
  const summary = balances.data?.summary;

  return (
    <section>
      <div className="page-header">
        <h1>Dashboard</h1>
        <div className="actions">
          <button className="btn btn-primary" onClick={() => setModal({ type: 'expense' })}>
            Add an expense
          </button>
          <button className="btn btn-accent" onClick={() => setModal({ type: 'settle' })}>
            Settle up
          </button>
        </div>
      </div>

      <ErrorMessage error={balances.error} onRetry={balances.reload} />
      {balances.loading && !balances.data ? (
        <Loading />
      ) : (
        summary && (
          <>
            <div className="summary">
              <div>
                <small>Total balance</small>
                <strong className={summary.net >= 0 ? 'positive' : 'negative'}>
                  {summary.net < 0 && '-'}
                  {formatMoney(Math.abs(summary.net))}
                </strong>
              </div>
              <div>
                <small>You owe</small>
                <strong className="negative">{formatMoney(summary.owes)}</strong>
              </div>
              <div>
                <small>You are owed</small>
                <strong className="positive">{formatMoney(summary.owed)}</strong>
              </div>
            </div>

            <div className="two-col">
              <BalanceColumn
                title="You owe"
                items={youOwe}
                empty="You don't owe anything"
                onSettle={(b) => setModal({ type: 'settle', from: currentUser.id, to: b.user.id, amount: -b.amount })}
              />
              <BalanceColumn
                title="You are owed"
                items={owesYou}
                empty="You are not owed anything"
                onSettle={(b) => setModal({ type: 'settle', from: b.user.id, to: currentUser.id, amount: b.amount })}
              />
            </div>
          </>
        )
      )}

      {modal?.type === 'expense' && (
        <Modal title="Add an expense" onClose={() => setModal(null)} wide>
          <ExpenseForm groups={groups.data ?? []} onSaved={() => setModal(null)} onCancel={() => setModal(null)} />
        </Modal>
      )}
      {modal?.type === 'settle' && (
        <Modal title="Settle up" onClose={() => setModal(null)}>
          <SettleUpForm
            people={users}
            from={modal.from}
            to={modal.to}
            amount={modal.amount}
            onSaved={() => setModal(null)}
            onCancel={() => setModal(null)}
          />
        </Modal>
      )}
    </section>
  );
}

function BalanceColumn({ title, items, empty, onSettle }) {
  return (
    <div className="card">
      <h2>{title}</h2>
      {items.length === 0 ? (
        <EmptyState title={empty} />
      ) : (
        <ul className="balance-list">
          {items.map((b) => (
            <li key={b.user.id}>
              <Link to={`/friends/${b.user.id}`} className="balance-person">
                <Avatar user={b.user} />
                <span>
                  {b.user.name}
                  <small className={b.amount > 0 ? 'positive' : 'negative'}>
                    {b.amount > 0 ? 'owes you ' : 'you owe '}
                    {formatMoney(Math.abs(b.amount))}
                  </small>
                </span>
              </Link>
              <button className="btn btn-small" onClick={() => onSettle(b)}>
                Settle
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
