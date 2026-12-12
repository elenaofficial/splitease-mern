import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, setActingUser } from '../api/client.js';

const AppContext = createContext(null);
const STORAGE_KEY = 'splitease.currentUserId';

/**
 * App-wide state: the list of people, who is "acting" (no auth by design), a `dataVersion`
 * counter that pages watch to refetch after any change, and toast messages.
 */
export function AppProvider({ children }) {
  const [users, setUsers] = useState([]);
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [currentUserId, setCurrentUserIdState] = useState(() => localStorage.getItem(STORAGE_KEY));
  const [dataVersion, setDataVersion] = useState(0);
  const [toasts, setToasts] = useState([]);
  const toastId = useRef(0);

  const refreshUsers = useCallback(async () => {
    try {
      const list = await api.listUsers();
      setUsers(list);
      setLoadError(null);
      return list;
    } catch (error) {
      setLoadError(error);
      return [];
    } finally {
      setUsersLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshUsers();
  }, [refreshUsers]);

  const setCurrentUserId = useCallback((id) => {
    setCurrentUserIdState(id);
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
  }, []);

  // Fall back to the first person if the stored id no longer exists.
  const currentUser = users.find((u) => u.id === currentUserId) ?? users[0] ?? null;
  setActingUser(currentUser?.id ?? null);

  const notifyChanged = useCallback(() => setDataVersion((v) => v + 1), []);

  const toast = useCallback((message, tone = 'success') => {
    const id = ++toastId.current;
    setToasts((list) => [...list, { id, message, tone }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 3500);
  }, []);

  const value = useMemo(
    () => ({
      users,
      usersLoaded,
      loadError,
      refreshUsers,
      currentUser,
      setCurrentUserId,
      dataVersion,
      notifyChanged,
      toast,
    }),
    [users, usersLoaded, loadError, refreshUsers, currentUser, setCurrentUserId, dataVersion, notifyChanged, toast],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside <AppProvider>');
  return context;
}
