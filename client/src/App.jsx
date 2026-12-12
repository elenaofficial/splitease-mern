import { Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import { EmptyState, ErrorMessage, Loading } from './components/ui.jsx';
import { UserForm } from './components/UserForm.jsx';
import { useApp } from './context/AppContext.jsx';
import { ActivityPage } from './pages/ActivityPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { FriendDetailPage } from './pages/FriendDetailPage.jsx';
import { FriendsPage } from './pages/FriendsPage.jsx';
import { GroupDetailPage } from './pages/GroupDetailPage.jsx';
import { GroupsPage } from './pages/GroupsPage.jsx';
import { NotificationsPage } from './pages/NotificationsPage.jsx';

export function App() {
  const { usersLoaded, loadError, refreshUsers, currentUser, setCurrentUserId } = useApp();

  if (!usersLoaded) return <Loading label="Connecting to SplitEase…" />;
  if (loadError && !currentUser) {
    return (
      <div className="welcome">
        <ErrorMessage error={loadError} onRetry={refreshUsers} />
      </div>
    );
  }
  if (!currentUser) {
    return (
      <div className="welcome">
        <h1>
          <span className="brand-mark">▲</span> Welcome to SplitEase
        </h1>
        <p className="muted">Create your profile to start splitting expenses with friends.</p>
        <div className="card">
          <UserForm submitLabel="Get started" onSaved={(user) => setCurrentUserId(user.id)} />
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="groups" element={<GroupsPage />} />
        <Route path="groups/:id" element={<GroupDetailPage />} />
        <Route path="friends" element={<FriendsPage />} />
        <Route path="friends/:id" element={<FriendDetailPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route
          path="*"
          element={
            <EmptyState title="Page not found">
              <Link to="/">Back to the dashboard</Link>
            </EmptyState>
          }
        />
      </Route>
    </Routes>
  );
}
