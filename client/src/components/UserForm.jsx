import { useState } from 'react';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { ErrorMessage, Field } from './ui.jsx';

/** Adds a person. Server-side validation errors are mapped back onto the fields. */
export function UserForm({ onSaved, onCancel, submitLabel = 'Add person' }) {
  const { refreshUsers, notifyChanged, toast } = useApp();
  const [form, setForm] = useState({ name: '', email: '', phone: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const local = {};
    if (form.name.trim().length < 2) local.name = 'Name must be at least 2 characters';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) local.email = 'Enter a valid email';
    setFieldErrors(local);
    if (Object.keys(local).length) return;

    setSaving(true);
    setError(null);
    try {
      const user = await api.createUser(form);
      await refreshUsers();
      notifyChanged();
      toast(`${user.name} added`);
      onSaved?.(user);
    } catch (err) {
      if (Array.isArray(err.details)) {
        setFieldErrors(Object.fromEntries(err.details.map((d) => [d.path, d.message])));
      }
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <form className="form" onSubmit={submit} noValidate>
      <ErrorMessage error={error} />
      <Field label="Name" error={fieldErrors.name}>
        <input value={form.name} onChange={set('name')} autoFocus maxLength={60} />
      </Field>
      <Field label="Email" error={fieldErrors.email}>
        <input type="email" value={form.email} onChange={set('email')} />
      </Field>
      <Field label="Phone (optional)" error={fieldErrors.phone}>
        <input value={form.phone} onChange={set('phone')} inputMode="tel" />
      </Field>
      <div className="form-actions">
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
