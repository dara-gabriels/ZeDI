const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';

let token: string | null = null;

export function setToken(t: string | null) {
  token = t;
  if (typeof window !== 'undefined') {
    if (t) localStorage.setItem('admin_token', t);
    else localStorage.removeItem('admin_token');
  }
}

export function loadToken() {
  if (typeof window !== 'undefined') {
    token = localStorage.getItem('admin_token');
  }
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...init, headers, credentials: 'include' });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string };
    throw new ApiError(res.status, body.message ?? res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// ── Auth ────────────────────────────────────────────────────────────────────────

export async function adminLogin(email: string, password: string) {
  return req<{ accessToken: string; requiresOtp: boolean }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, deviceId: 'admin-console', platform: 'web' }),
  });
}

// ── Stats ────────────────────────────────────────────────────────────────────────

export interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  totalWalletBalanceKobo: string;
  openTickets: number;
  pendingKycVerifications: number;
}

export async function getStats() {
  return req<AdminStats>('/admin/stats');
}

// ── Users ────────────────────────────────────────────────────────────────────────

export interface UserRow {
  id: string;
  email: string;
  phone: string;
  kycLevel: number;
  status: string;
  isAdmin: boolean;
  fullName: string | null;
  createdAt: string;
}

export interface UsersResponse {
  users: UserRow[];
  total: number;
  page: number;
  limit: number;
}

export async function listUsers(page = 1, limit = 20, query?: string) {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (query) qs.set('query', query);
  return req<UsersResponse>(`/admin/users?${qs}`);
}

export async function getUserDetail(userId: string) {
  return req<{ user: UserRow & { sessions: unknown[]; devices: unknown[]; identityVerifications: unknown[] } }>(`/admin/users/${userId}`);
}

export async function suspendUser(userId: string, reason: string) {
  return req<void>(`/admin/users/${userId}/suspend`, { method: 'POST', body: JSON.stringify({ reason }) });
}

export async function unsuspendUser(userId: string) {
  return req<void>(`/admin/users/${userId}/unsuspend`, { method: 'POST' });
}

export async function overrideKycLevel(userId: string, level: number, reason: string) {
  return req<void>(`/admin/users/${userId}/kyc-level`, { method: 'PATCH', body: JSON.stringify({ level, reason }) });
}

// ── KYC Queue ────────────────────────────────────────────────────────────────────

export interface KycQueueItem {
  userId: string;
  email: string;
  fullName: string | null;
  kycLevel: number;
  verificationType: string;
  reference: string;
  createdAt: string;
}

export async function getKycQueue() {
  return req<KycQueueItem[]>('/admin/kyc/queue');
}

export async function approveKyc(reference: string) {
  return req<void>(`/admin/kyc/${reference}/approve`, { method: 'POST' });
}

export async function rejectKyc(reference: string, reason: string) {
  return req<void>(`/admin/kyc/${reference}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
}

// ── Tickets ────────────────────────────────────────────────────────────────────────

export interface TicketRow {
  id: string;
  subject: string;
  status: string;
  priority: string;
  category: string;
  createdAt: string;
  user: { email: string } | null;
}

export async function listTickets(status?: string) {
  const qs = status ? `?status=${status}` : '';
  return req<{ tickets: TicketRow[]; total: number }>(`/admin/tickets${qs}`);
}

export async function resolveTicket(ticketId: string) {
  return req<void>(`/admin/tickets/${ticketId}/resolve`, { method: 'POST' });
}

export async function replyToTicket(ticketId: string, message: string) {
  return req<void>(`/admin/tickets/${ticketId}/reply`, { method: 'POST', body: JSON.stringify({ message }) });
}
