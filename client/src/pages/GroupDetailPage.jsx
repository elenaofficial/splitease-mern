import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { ExpenseForm } from '../components/ExpenseForm.jsx';
import { ExpenseList } from '../components/ExpenseList.jsx';
import { SettleUpForm } from '../components/SettleUpForm.jsx';
import { Avatar, EmptyState, ErrorMessage, formatDate, Loading, Modal } from '../components/ui.jsx';
import { useApp } from '../context/AppContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatMoney } from '../utils/money.js';

const TABS = ['Expenses', 'Balances', 'Payments', 'Members'];

export function GroupDetailPage() {
  const { id } = useParams();
  const { dataVersion } = useApp();
  const [tab, setTab] = useState('Expenses');
  const [modal, setModal] = useState(null);

  const group = useApi(() => api.getGroup(id), [id, dataVersion]);
  const expenses = useApi(() => api.getGroupExpenses(id), [id, dataVersion]);
  const balances = useApi(() => api.getGroupBalances(id), [id, dataVersion]);
  const settlements = useApi(() => api.getGroupSettlements(id), [id, dataVersion]);

  if (group.error) return <ErrorMessage error={group.error} onRetry={group.reload} />;
  if (!group.data) return <Loading />;
  const g = group.data;
  const close = () => setModal(null);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>{g.title}</h1>
          {g.description && <p className="muted">{g.description}</p>}
        </div>
        <div className="actions">
          <button className="btn btn-primary" onClick={() => setModal({ type: 'expense' })}>
            Add an expense
          </button>
          <button className="btn btn-accent" onClick={() => setModal({ type: 'settle' })}>
            Settle up
          </button>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      <div className="card">
        {tab === 'Expenses' && (
          <>
            <ErrorMessage error={expenses.error} onRetry={expenses.reload} />
            {expenses.data ? (
              <ExpenseList expenses={expenses.data.items} fixedGroup={g} emptyText="No expenses in this group yet." />
            ) : (
              <Loading />
            )}
          </>
        )}
        {tab === 'Balances' && (
          <BalancesTab
            state={balances}
            onRecord={(p) => setModal({ type: 'settle', from: p.from.id, to: p.to.id, amount: p.amount })}
          />
        )}
        {tab === 'Payments' && <PaymentsTab state={settlements} />}
        {tab === 'Members' && <MembersTab group={g} />}
      </div>

      {modal?.type === 'expense' && (
        <Modal title={`Add an expense to ${g.title}`} onClose={close} wide>
          <ExpenseForm fixedGroup={g} onSaved={close} onCancel={close} />
        </Modal>
      )}
      {modal?.type === 'settle' && (
        <Modal title="Record a payment" onClose={close}>
          <SettleUpForm
            people={g.members}
            groupId={g.id}
            from={modal.from}
            to={modal.to}
            amount={modal.amount}
            onSaved={close}
            onCancel={close}
          />
        </Modal>
      )}
    </section>
  );
}

function BalancesTab({ state, onRecord }) {
  const { currentUser } = useApp();
  if (state.error) return <ErrorMessage error={state.error} onRetry={state.reload} />;
  if (!state.data) return <Loading />;
  const { balances, payments } = state.data;
  const name = (u) => (u.id === currentUser.id ? 'You' : u.name);

  return (
    <div className="two-col">
      <div>
        <h2>Group balances</h2>
        <ul className="balance-list">
          {balances.map((b) => (
            <li key={b.user.id}>
              <span className="balance-person">
                <Avatar user={b.user} />
                <span>
                  {b.user.name}
                  {!b.isMember && <span className="badge">left group</span>}
                  <small className={b.amount > 0 ? 'positive' : b.amount < 0 ? 'negative' : 'muted'}>
                    {b.amount > 0 ? `gets back ${formatMoney(b.amount)}` : b.amount < 0 ? `owes ${formatMoney(-b.amount)}` : 'settled up'}
                  </small>
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2>Suggested payments</h2>
        <p className="muted small">Debts are simplified so the group settles with the fewest transfers.</p>
        {payments.length === 0 ? (
          <EmptyState title="Everyone is settled up 🎉" />
        ) : (
          <ul className="balance-list">
            {payments.map((p) => (
              <li key={`${p.from.id}-${p.to.id}`}>
                <span>
                  <strong>{name(p.from)}</strong> {p.from.id === currentUser.id ? 'pay' : 'pays'} <strong>{name(p.to)}</strong>{' '}
                  <span className="negative">{formatMoney(p.amount)}</span>
                </span>
                <button className="btn btn-small" onClick={() => onRecord(p)}>
                  Record
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function PaymentsTab({ state }) {
  const { notifyChanged, toast } = useApp();
  const [error, setError] = useState(null);
  if (state.error) return <ErrorMessage error={state.error} onRetry={state.reload} />;
  if (!state.data) return <Loading />;
  if (state.data.length === 0) return <EmptyState title="No payments recorded yet." />;

  async function undo(payment) {
    if (!window.confirm('Delete this payment?')) return;
    try {
      await api.deleteSettlement(payment.id);
      toast('Payment deleted');
      notifyChanged();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <ErrorMessage error={error} />
      <ul className="balance-list">
        {state.data.map((p) => (
          <li key={p.id}>
            <span>
              💸 <strong>{p.from.name}</strong> paid <strong>{p.to.name}</strong> {formatMoney(p.amount, p.currency)}
              <small className="muted">
                {formatDate(p.date)}
                {p.note && ` · ${p.note}`}
              </small>
            </span>
            <button className="btn btn-small" onClick={() => undo(p)}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function MembersTab({ group }) {
  const { users, notifyChanged, toast } = useApp();
  const [selected, setSelected] = useState('');
  const [error, setError] = useState(null);
  const memberIds = new Set(group.members.map((m) => m.id));
  const candidates = users.filter((u) => !memberIds.has(u.id));

  async function run(action, message) {
    setError(null);
    try {
      await action();
      toast(message);
      notifyChanged();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <ErrorMessage error={error} />
      <ul className="balance-list">
        {group.members.map((m) => (
          <li key={m.id}>
            <span className="balance-person">
              <Avatar user={m} />
              <span>
                {m.name}
                <small className="muted">{m.email}</small>
              </span>
            </span>
            <button
              className="btn btn-small"
              onClick={() => run(() => api.removeMember(group.id, m.id), `${m.name} removed from the group`)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      {candidates.length > 0 && (
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (selected) run(() => api.addMembers(group.id, [selected]), 'Member added').then(() => setSelected(''));
          }}
        >
          <select value={selected} onChange={(e) => setSelected(e.target.value)} aria-label="Person to add">
            <option value="">Add someone…</option>
            {candidates.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <button className="btn btn-primary" type="submit" disabled={!selected}>
            Add
          </button>
        </form>
      )}
    </>
  );
}
