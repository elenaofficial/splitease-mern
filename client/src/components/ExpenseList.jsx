import { useState } from 'react';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { formatMoney } from '../utils/money.js';
import { ExpenseForm } from './ExpenseForm.jsx';
import { Avatar, EmptyState, ErrorMessage, formatDate, Modal } from './ui.jsx';

/** What this expense means for the acting user: lent, borrowed or not involved. */
function yourPosition(expense, userId) {
  const share = expense.splits.find((s) => s.user.id === userId)?.amount ?? 0;
  if (expense.paidBy.id === userId) {
    const lent = expense.amount - share;
    return lent > 0 ? { label: 'you lent', amount: lent, tone: 'positive' } : { label: 'just you', amount: 0 };
  }
  if (share > 0) return { label: 'you borrowed', amount: share, tone: 'negative' };
  return { label: 'not involved', amount: 0 };
}

export function ExpenseList({ expenses, groups, fixedGroup, emptyText = 'No expenses yet.' }) {
  const { currentUser } = useApp();
  const [openId, setOpenId] = useState(null);
  const open = expenses.find((e) => e.id === openId);

  if (expenses.length === 0) return <EmptyState title={emptyText} />;

  return (
    <>
      <ul className="expense-list">
        {expenses.map((expense) => {
          const pos = yourPosition(expense, currentUser?.id);
          const date = new Date(expense.date);
          return (
            <li key={expense.id}>
              <button type="button" className="expense-row" onClick={() => setOpenId(expense.id)}>
                <span className="expense-date">
                  <small>{date.toLocaleString('en-IN', { month: 'short' })}</small>
                  {date.getDate()}
                </span>
                <span className="expense-main">
                  <strong>
                    {expense.title}
                    {expense.isSettled && <span className="badge">settled</span>}
                  </strong>
                  <small className="muted">
                    {expense.paidBy.id === currentUser?.id ? 'You' : expense.paidBy.name} paid{' '}
                    {formatMoney(expense.amount, expense.currency)}
                    {!fixedGroup && expense.group && ` · ${expense.group.title}`}
                  </small>
                </span>
                <span className={`expense-position ${pos.tone ?? 'muted'}`}>
                  <small>{pos.label}</small>
                  {pos.amount > 0 && formatMoney(pos.amount, expense.currency)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {open && <ExpenseDetail expense={open} groups={groups} fixedGroup={fixedGroup} onClose={() => setOpenId(null)} />}
    </>
  );
}

function ExpenseDetail({ expense, groups, fixedGroup, onClose }) {
  const { currentUser, notifyChanged, toast } = useApp();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run(action, message) {
    setBusy(true);
    setError(null);
    try {
      await action();
      toast(message);
      notifyChanged();
      onClose();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <Modal title="Edit expense" onClose={onClose} wide>
        <ExpenseForm
          expense={expense}
          groups={groups}
          fixedGroup={fixedGroup}
          onSaved={onClose}
          onCancel={() => setEditing(false)}
        />
      </Modal>
    );
  }

  return (
    <Modal title={expense.title} onClose={onClose}>
      <ErrorMessage error={error} />
      <div className="detail-amount">{formatMoney(expense.amount, expense.currency)}</div>
      <p className="muted">
        Added {formatDate(expense.date)}
        {expense.group && ` in ${expense.group.title}`} · split{' '}
        {{ EQUAL: 'equally', EXACT: 'by exact amounts', PERCENTAGE: 'by percentage' }[expense.splitType]}
        {expense.isSettled && <span className="badge">settled</span>}
      </p>

      <ul className="split-detail">
        <li>
          <Avatar user={expense.paidBy} size={28} />
          <strong>{expense.paidBy.id === currentUser?.id ? 'You' : expense.paidBy.name}</strong> paid{' '}
          {formatMoney(expense.amount, expense.currency)}
        </li>
        {expense.splits.map((split) => (
          <li key={split.user.id} className="indent">
            <Avatar user={split.user} size={24} />
            {split.user.id === currentUser?.id ? 'You' : split.user.name}{' '}
            {split.user.id === currentUser?.id ? 'owe' : 'owes'} {formatMoney(split.amount, expense.currency)}
            {split.percent != null && <span className="muted"> ({split.percent}%)</span>}
          </li>
        ))}
      </ul>
      {expense.notes && <p className="notes">{expense.notes}</p>}

      <div className="form-actions">
        <button
          type="button"
          className="btn btn-danger"
          disabled={busy}
          onClick={() => window.confirm(`Delete "${expense.title}"?`) && run(() => api.deleteExpense(expense.id), 'Expense deleted')}
        >
          Delete
        </button>
        {!expense.isSettled && (
          <>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() =>
                // Payments aren't linked to expenses, so settling an expense whose shares were
                // also recorded via "Settle up" would cancel the same debt twice.
                window.confirm(
                  'Mark every share of this expense as paid?\n\nOnly do this if the shares were paid outside SplitEase. ' +
                    'If you already recorded these payments with "Settle up", this would count them twice.',
                ) && run(() => api.settleExpense(expense.id), 'Expense marked as settled')
              }
            >
              Mark settled
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setEditing(true)}>
              Edit
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
