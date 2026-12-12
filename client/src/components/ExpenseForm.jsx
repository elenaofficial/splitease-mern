import { useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { formatMoney, parseAmount, toInputAmount } from '../utils/money.js';
import { previewSplit } from '../utils/splits.js';
import { ErrorMessage, Field } from './ui.jsx';

const SPLIT_LABELS = { EQUAL: 'Equally', EXACT: 'Exact amounts', PERCENTAGE: 'By percentage' };
const today = () => new Date().toISOString().slice(0, 10);

function initialState(expense, defaults) {
  if (!expense) {
    return {
      title: '',
      amountText: '',
      paidBy: defaults.paidBy,
      groupId: defaults.groupId ?? '',
      splitType: 'EQUAL',
      selected: defaults.selected,
      exact: {},
      percent: {},
      notes: '',
      date: today(),
    };
  }
  const exact = {};
  const percent = {};
  for (const split of expense.splits) {
    exact[split.user.id] = toInputAmount(split.amount);
    if (split.percent != null) percent[split.user.id] = String(split.percent);
  }
  return {
    title: expense.title,
    amountText: toInputAmount(expense.amount),
    paidBy: expense.paidBy.id,
    groupId: expense.group?.id ?? '',
    splitType: expense.splitType,
    selected: expense.splits.map((s) => s.user.id),
    exact,
    percent,
    notes: expense.notes ?? '',
    date: expense.date ? expense.date.slice(0, 10) : today(),
  };
}

/**
 * Create or edit an expense. `groups` are the groups the acting user can pick from;
 * `fixedGroup` locks the form to one group (used on the group page).
 */
export function ExpenseForm({ expense, groups = [], fixedGroup, onSaved, onCancel }) {
  const { users, currentUser, notifyChanged, toast } = useApp();
  const groupOptions = fixedGroup ? [fixedGroup] : groups;

  const [form, setForm] = useState(() => {
    const groupId = fixedGroup?.id ?? '';
    const members = fixedGroup ? fixedGroup.members.map((m) => m.id) : [currentUser?.id].filter(Boolean);
    return initialState(expense, { paidBy: currentUser?.id ?? '', groupId, selected: members });
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [saving, setSaving] = useState(false);

  const selectedGroup = groupOptions.find((g) => g.id === form.groupId) ?? null;
  const candidates = selectedGroup ? selectedGroup.members : users;
  const amount = parseAmount(form.amountText);

  const participants = useMemo(
    () =>
      form.selected.map((user) => ({
        user,
        amount: parseAmount(form.exact[user] ?? ''),
        percent: form.percent[user] === undefined || form.percent[user] === '' ? null : Number(form.percent[user]),
      })),
    [form.selected, form.exact, form.percent],
  );
  const preview = previewSplit(amount, form.splitType, participants);

  const update = (patch) => setForm((f) => ({ ...f, ...patch }));

  const changeGroup = (groupId) => {
    const group = groupOptions.find((g) => g.id === groupId);
    const allowed = new Set((group ? group.members : users).map((m) => m.id));
    setForm((f) => ({
      ...f,
      groupId,
      selected: group ? [...allowed] : f.selected.filter((id) => allowed.has(id)),
      paidBy: allowed.has(f.paidBy) ? f.paidBy : (currentUser?.id ?? ''),
    }));
  };

  const toggle = (userId) =>
    setForm((f) => ({
      ...f,
      selected: f.selected.includes(userId) ? f.selected.filter((id) => id !== userId) : [...f.selected, userId],
    }));

  const splitEvenly = () => {
    const n = form.selected.length;
    if (!n) return;
    if (form.splitType === 'PERCENTAGE') {
      const each = Math.floor((10000 / n)) / 100;
      const pct = {};
      form.selected.forEach((id, i) => {
        pct[id] = String(i === n - 1 ? Math.round((100 - each * (n - 1)) * 100) / 100 : each);
      });
      update({ percent: pct });
    } else if (amount) {
      const shares = previewSplit(amount, 'EQUAL', form.selected.map((user) => ({ user }))).shares;
      update({ exact: Object.fromEntries(Object.entries(shares).map(([id, v]) => [id, toInputAmount(v)])) });
    }
  };

  function validate() {
    const next = {};
    if (!form.title.trim()) next.title = 'Give the expense a name';
    if (amount == null || amount <= 0) next.amount = 'Enter a valid amount, e.g. 250 or 99.50';
    if (!form.paidBy) next.paidBy = 'Who paid?';
    if (form.selected.length === 0) next.participants = 'Pick at least one person';
    else if (preview.error) next.participants = preview.error;
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(event) {
    event.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    const body = {
      title: form.title.trim(),
      amount,
      paidBy: form.paidBy,
      splitType: form.splitType,
      participants: participants.map((p) => {
        if (form.splitType === 'EXACT') return { user: p.user, amount: p.amount };
        if (form.splitType === 'PERCENTAGE') return { user: p.user, percent: p.percent };
        return { user: p.user };
      }),
      group: form.groupId || null,
      notes: form.notes,
      date: form.date,
    };

    setSaving(true);
    try {
      const saved = expense
        ? await api.updateExpense(expense.id, { ...body, version: expense.version })
        : await api.createExpense(body);
      toast(expense ? 'Expense updated' : 'Expense added');
      notifyChanged();
      onSaved?.(saved);
    } catch (error) {
      setSubmitError(error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <ErrorMessage error={submitError} />

      <div className="form-row">
        <Field label="Description" error={errors.title}>
          <input
            value={form.title}
            onChange={(e) => update({ title: e.target.value })}
            placeholder="e.g. Dinner at Fisherman's Wharf"
            maxLength={100}
            autoFocus
          />
        </Field>
        <Field label="Amount (₹)" error={errors.amount}>
          <input
            value={form.amountText}
            onChange={(e) => update({ amountText: e.target.value })}
            inputMode="decimal"
            placeholder="0.00"
          />
        </Field>
      </div>

      <div className="form-row">
        <Field label="Group">
          <select value={form.groupId} onChange={(e) => changeGroup(e.target.value)} disabled={Boolean(fixedGroup)}>
            {!fixedGroup && <option value="">No group</option>}
            {groupOptions.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Paid by" error={errors.paidBy}>
          <select value={form.paidBy} onChange={(e) => update({ paidBy: e.target.value })}>
            <option value="">Select…</option>
            {candidates.map((u) => (
              <option key={u.id} value={u.id}>
                {u.id === currentUser?.id ? `${u.name} (you)` : u.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date">
          <input type="date" value={form.date} onChange={(e) => update({ date: e.target.value })} />
        </Field>
      </div>

      <fieldset className="split-box">
        <legend>Split</legend>
        <div className="segmented" role="radiogroup" aria-label="Split type">
          {Object.entries(SPLIT_LABELS).map(([type, label]) => (
            <button
              type="button"
              key={type}
              role="radio"
              aria-checked={form.splitType === type}
              className={form.splitType === type ? 'active' : ''}
              onClick={() => update({ splitType: type })}
            >
              {label}
            </button>
          ))}
          {form.splitType !== 'EQUAL' && (
            <button type="button" className="link-btn" onClick={splitEvenly}>
              Fill evenly
            </button>
          )}
        </div>

        <ul className="participants">
          {candidates.map((u) => {
            const checked = form.selected.includes(u.id);
            return (
              <li key={u.id} className={checked ? '' : 'unchecked'}>
                <label className="participant-name">
                  <input type="checkbox" checked={checked} onChange={() => toggle(u.id)} />
                  {u.id === currentUser?.id ? `${u.name} (you)` : u.name}
                </label>
                {checked && form.splitType === 'EXACT' && (
                  <input
                    className="share-input"
                    aria-label={`Amount for ${u.name}`}
                    inputMode="decimal"
                    placeholder="0.00"
                    value={form.exact[u.id] ?? ''}
                    onChange={(e) => update({ exact: { ...form.exact, [u.id]: e.target.value } })}
                  />
                )}
                {checked && form.splitType === 'PERCENTAGE' && (
                  <span className="share-input-wrap">
                    <input
                      className="share-input"
                      aria-label={`Percent for ${u.name}`}
                      inputMode="decimal"
                      placeholder="0"
                      value={form.percent[u.id] ?? ''}
                      onChange={(e) => update({ percent: { ...form.percent, [u.id]: e.target.value } })}
                    />
                    %
                  </span>
                )}
                <span className="share-preview">
                  {checked && preview.shares[u.id] != null ? formatMoney(preview.shares[u.id]) : ''}
                </span>
              </li>
            );
          })}
        </ul>
        {form.splitType !== 'EQUAL' && amount > 0 && preview.remaining !== 0 && (
          <p className="split-remaining">
            {form.splitType === 'EXACT'
              ? `${formatMoney(Math.abs(preview.remaining))} ${preview.remaining > 0 ? 'left to assign' : 'over the total'}`
              : `${Math.abs(preview.remaining)}% ${preview.remaining > 0 ? 'left to assign' : 'over 100%'}`}
          </p>
        )}
        {errors.participants && <p className="field-error">{errors.participants}</p>}
      </fieldset>

      <Field label="Notes (optional)">
        <textarea value={form.notes} onChange={(e) => update({ notes: e.target.value })} rows={2} maxLength={500} />
      </Field>

      <div className="form-actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving…' : expense ? 'Save changes' : 'Add expense'}
        </button>
      </div>
    </form>
  );
}
