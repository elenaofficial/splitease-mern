/** Thin fetch wrapper: JSON in/out, acting-user header, and errors as ApiError. */

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

let actingUserId = null;
export function setActingUser(id) {
  actingUserId = id;
}

async function request(method, path, body) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (actingUserId) headers['X-User-Id'] = actingUserId;

  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the API running?');
  }

  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(response.status, data?.error?.message ?? `Request failed (${response.status})`, data?.error?.details);
  }
  return data;
}

const query = (params) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== ''));
  const text = search.toString();
  return text ? `?${text}` : '';
};

export const api = {
  // users
  listUsers: () => request('GET', '/users'),
  createUser: (body) => request('POST', '/users', body),
  getUser: (id) => request('GET', `/users/${id}`),
  getUserBalances: (id) => request('GET', `/users/${id}/balances`),
  getUserExpenses: (id, params = {}) => request('GET', `/users/${id}/expenses${query(params)}`),
  getUserGroups: (id) => request('GET', `/users/${id}/groups`),
  getNotifications: (id) => request('GET', `/users/${id}/notifications`),
  markAllRead: (id) => request('POST', `/users/${id}/notifications/read-all`),

  // groups
  createGroup: (body) => request('POST', '/groups', body),
  getGroup: (id) => request('GET', `/groups/${id}`),
  addMembers: (id, members) => request('POST', `/groups/${id}/members`, { members }),
  removeMember: (id, userId) => request('DELETE', `/groups/${id}/members/${userId}`),
  getGroupExpenses: (id) => request('GET', `/groups/${id}/expenses?limit=200`),
  getGroupBalances: (id) => request('GET', `/groups/${id}/balances`),
  getGroupSettlements: (id) => request('GET', `/groups/${id}/settlements`),

  // expenses
  createExpense: (body) => request('POST', '/expenses', body),
  updateExpense: (id, body) => request('PUT', `/expenses/${id}`, body),
  deleteExpense: (id) => request('DELETE', `/expenses/${id}`),
  settleExpense: (id) => request('POST', `/expenses/${id}/settle`),

  // settlements
  createSettlement: (body) => request('POST', '/settlements', body),
  listSettlements: (params) => request('GET', `/settlements${query(params)}`),
  deleteSettlement: (id) => request('DELETE', `/settlements/${id}`),
};
