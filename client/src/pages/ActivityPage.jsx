import { api } from '../api/client.js';
import { ExpenseList } from '../components/ExpenseList.jsx';
import { ErrorMessage, Loading } from '../components/ui.jsx';
import { useApp } from '../context/AppContext.jsx';
import { useApi } from '../hooks/useApi.js';

/** Every expense the acting user is part of, across groups and one-off expenses. */
export function ActivityPage() {
  const { currentUser, dataVersion } = useApp();
  const expenses = useApi(() => api.getUserExpenses(currentUser.id, { limit: 200 }), [currentUser.id, dataVersion]);
  const groups = useApi(() => api.getUserGroups(currentUser.id), [currentUser.id, dataVersion]);

  return (
    <section>
      <div className="page-header">
        <h1>All expenses</h1>
      </div>
      <ErrorMessage error={expenses.error} onRetry={expenses.reload} />
      {expenses.loading && !expenses.data ? (
        <Loading />
      ) : (
        expenses.data && (
          <div className="card">
            <ExpenseList expenses={expenses.data.items} groups={groups.data ?? []} emptyText="You have no expenses yet." />
          </div>
        )
      )}
    </section>
  );
}
