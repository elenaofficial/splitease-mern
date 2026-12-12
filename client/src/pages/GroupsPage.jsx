import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { Avatar, EmptyState, ErrorMessage, Field, Loading, Modal } from '../components/ui.jsx';
import { useApp } from '../context/AppContext.jsx';
import { useApi } from '../hooks/useApi.js';

export function GroupsPage() {
  const { currentUser, dataVersion } = useApp();
  const [creating, setCreating] = useState(false);
  const groups = useApi(() => api.getUserGroups(currentUser.id), [currentUser.id, dataVersion]);

  return (
    <section>
      <div className="page-header">
        <h1>Groups</h1>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>
          Start a new group
        </button>
      </div>
      <ErrorMessage error={groups.error} onRetry={groups.reload} />
      {groups.loading && !groups.data ? (
        <Loading />
      ) : groups.data?.length === 0 ? (
        <EmptyState title="You're not in any groups yet">Create one for a trip, your flat or a team lunch.</EmptyState>
      ) : (
        <div className="grid">
          {(groups.data ?? []).map((g) => (
            <Link key={g.id} to={`/groups/${g.id}`} className="card group-card">
              <h2>{g.title}</h2>
              {g.description && <p className="muted">{g.description}</p>}
              <div className="avatar-stack">
                {g.members.slice(0, 6).map((m) => (
                  <Avatar key={m.id} user={m} size={28} />
                ))}
                <span className="muted small">{g.members.length} members</span>
              </div>
            </Link>
          ))}
        </div>
      )}
      {creating && (
        <Modal title="Start a new group" onClose={() => setCreating(false)}>
          <CreateGroupForm onCancel={() => setCreating(false)} />
        </Modal>
      )}
    </section>
  );
}

function CreateGroupForm({ onCancel }) {
  const { users, currentUser, notifyChanged, toast } = useApp();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [members, setMembers] = useState([]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const others = users.filter((u) => u.id !== currentUser.id);
  const toggle = (id) => setMembers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));

  async function submit(event) {
    event.preventDefault();
    if (title.trim().length < 2) return setError(new Error('Group name must be at least 2 characters'));
    setSaving(true);
    setError(null);
    try {
      const group = await api.createGroup({ title, description, members: [currentUser.id, ...members] });
      toast(`Group "${group.title}" created`);
      notifyChanged();
      navigate(`/groups/${group.id}`);
    } catch (err) {
      setError(err);
      setSaving(false);
    }
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <ErrorMessage error={error} />
      <Field label="Group name">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} autoFocus placeholder="e.g. Goa Trip" />
      </Field>
      <Field label="Description (optional)">
        <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
      </Field>
      <fieldset className="split-box">
        <legend>Members</legend>
        <p className="muted small">You are added automatically.</p>
        {others.length === 0 && <p className="muted">Add friends first from the Friends page.</p>}
        <ul className="participants">
          {others.map((u) => (
            <li key={u.id}>
              <label className="participant-name">
                <input type="checkbox" checked={members.includes(u.id)} onChange={() => toggle(u.id)} />
                {u.name} <span className="muted small">{u.email}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="form-actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Creating…' : 'Create group'}
        </button>
      </div>
    </form>
  );
}
