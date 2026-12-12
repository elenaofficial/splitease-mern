import { NavLink, Outlet } from 'react-router-dom';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { Avatar } from './ui.jsx';

export function Layout() {
  const { users, currentUser, setCurrentUserId, dataVersion } = useApp();
  const groups = useApi(
    () => (currentUser ? api.getUserGroups(currentUser.id) : Promise.resolve([])),
    [currentUser?.id, dataVersion],
  );
  const notifications = useApi(
    () => (currentUser ? api.getNotifications(currentUser.id) : Promise.resolve({ unread: 0 })),
    [currentUser?.id, dataVersion],
  );
  const unread = notifications.data?.unread ?? 0;

  return (
    <div className="shell">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <span className="brand-mark">▲</span> SplitEase
        </NavLink>
        <div className="topbar-right">
          <NavLink to="/notifications" className="bell" aria-label={`Notifications (${unread} unread)`}>
            🔔{unread > 0 && <span className="bell-count">{unread}</span>}
          </NavLink>
          <label className="acting-as">
            <Avatar user={currentUser} size={28} />
            <span className="sr-only">Acting as</span>
            <select value={currentUser?.id ?? ''} onChange={(e) => setCurrentUserId(e.target.value)}>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <aside className="sidebar">
        <nav>
          <NavLink to="/" end>
            Dashboard
          </NavLink>
          <NavLink to="/activity">All expenses</NavLink>
          <NavLink to="/friends">Friends</NavLink>
          <NavLink to="/groups" end>
            Groups
          </NavLink>
        </nav>
        <div className="sidebar-section">
          <div className="sidebar-title">Your groups</div>
          {(groups.data ?? []).map((g) => (
            <NavLink key={g.id} to={`/groups/${g.id}`} className="sidebar-group">
              {g.title}
            </NavLink>
          ))}
          {groups.data?.length === 0 && <span className="muted small">No groups yet</span>}
        </div>
      </aside>

      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
