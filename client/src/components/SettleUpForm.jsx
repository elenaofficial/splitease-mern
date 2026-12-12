import { useState } from 'react';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { parseAmount, toInputAmount } from '../utils/money.js';
import { ErrorMessage, Field } from './ui.jsx';

/** Records a cash payment between two people ("settle up"). */
export function SettleUpForm({ people, from, to, amount, groupId, onSaved, onCancel }) {
  const { currentUser, notifyChanged, toast } = useApp();
  const [form, setForm] = useState({
    from: from ?? currentUser?.id ?? '',
    to: to ?? '',
    amountText: amount ? toInputAmount(amount) : '',
    note: '',
  });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const label = (u) => (u.id === currentUser?.id ? `${u.name} (you)` : u.name);

  async function submit(event) {
    event.preventDefault();
    const value = parseAmount(form.amountText);
    if (!form.from || !form.to) return setError(new Error('Choose who paid and who received the money'));
    if (form.from === form.to) return setError(new Error('Payer and recipient must be different people'));
    if (!value) return setError(new Error('Enter a valid amount'));

    setSaving(true);
    setError(null);
    try {
      await api.createSettlement({ from: form.from, to: form.to, amount: value, group: groupId ?? null, note: form.note });
      toast('Payment recorded');
      notifyChanged();
      onSaved?.();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <ErrorMessage error={error} />
      <div className="form-row">
        <Field label="Paid by">
          <select value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })}>
            <option value="">Select…</option>
            {people.map((u) => (
              <option key={u.id} value={u.id}>
                {label(u)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Paid to">
          <select value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })}>
            <option value="">Select…</option>
            {people.map((u) => (
              <option key={u.id} value={u.id}>
                {label(u)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="form-row">
        <Field label="Amount (₹)">
          <input
            value={form.amountText}
            onChange={(e) => setForm({ ...form, amountText: e.target.value })}
            inputMode="decimal"
            placeholder="0.00"
          />
        </Field>
        <Field label="Note (optional)">
          <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={200} placeholder="e.g. UPI" />
        </Field>
      </div>
      <div className="form-actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving…' : 'Record payment'}
        </button>
      </div>
    </form>
  );
}
