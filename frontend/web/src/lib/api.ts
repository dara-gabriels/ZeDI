/**
 * Typed API client for the ZeDI backend.
 * Base URL: VITE_API_URL (defaults to http://localhost:3001/v1 for local dev).
 * Refresh token is in an HttpOnly cookie — handled by the browser automatically.
 * Access token is stored in memory only (never localStorage).
 */

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3001/v1';

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string>),
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include', // send HttpOnly refresh cookie
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string };
    throw new ApiError(res.status, body.message ?? res.statusText);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ── Auth endpoints ─────────────────────────────────────────────────────────

export interface LoginResponse {
  accessToken?: string;
  requiresOtp: boolean;
  message?: string;
}

export interface TokenPair {
  accessToken: string;
  requiresOtp: false;
}

export async function apiSendPhoneOtp(phone: string): Promise<void> {
  return request<void>('/auth/phone/otp/send', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  });
}

export async function apiVerifyPhoneOtp(phone: string, code: string): Promise<void> {
  return request<void>('/auth/phone/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ phone, code }),
  });
}

export async function apiSendEmailOtp(phone: string, email: string): Promise<void> {
  return request<void>('/auth/email/otp/send', {
    method: 'POST',
    body: JSON.stringify({ phone, email }),
  });
}

export async function apiVerifyEmailOtp(phone: string, email: string, code: string): Promise<void> {
  return request<void>('/auth/email/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ phone, email, code }),
  });
}

export async function apiBiometricStatus(): Promise<{ enabled: boolean }> {
  return request<{ enabled: boolean }>('/auth/biometric/status');
}

export async function apiBiometricRegisterOptions(deviceName?: string): Promise<PublicKeyCredentialCreationOptions> {
  return request<PublicKeyCredentialCreationOptions>('/auth/biometric/register/options', {
    method: 'POST',
    body: JSON.stringify({ deviceName }),
  });
}

export async function apiBiometricRegisterVerify(
  credential: unknown,
  deviceInfo: { deviceId: string; fingerprint: string; platform: string; userAgent?: string },
): Promise<void> {
  return request<void>('/auth/biometric/register/verify', {
    method: 'POST',
    body: JSON.stringify({ credential, ...deviceInfo }),
  });
}

export async function apiBiometricLoginOptions(deviceId?: string): Promise<PublicKeyCredentialRequestOptions> {
  return request<PublicKeyCredentialRequestOptions>('/auth/biometric/login/options', {
    method: 'POST',
    body: JSON.stringify({ deviceId }),
  });
}

export async function apiBiometricLoginVerify(
  credential: unknown,
  deviceInfo: { deviceId: string; fingerprint: string; platform: string; userAgent?: string },
): Promise<{ accessToken: string }> {
  return request<{ accessToken: string }>('/auth/biometric/login/verify', {
    method: 'POST',
    body: JSON.stringify({ credential, ...deviceInfo }),
  });
}

export async function apiBiometricDisable(): Promise<void> {
  return request<void>('/auth/biometric/disable', { method: 'POST' });
}

export async function apiSignup(body: {
  phone: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  deviceId: string;
  fingerprint: string;
  platform: string;
}): Promise<{ accessToken: string }> {
  return request<{ accessToken: string }>('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ ...body, userAgent: navigator.userAgent }),
  });
}

export async function apiLogin(body: {
  email: string;
  password: string;
  deviceId: string;
  fingerprint: string;
  platform: string;
  userAgent?: string;
}): Promise<LoginResponse> {
  return request<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ ...body, userAgent: navigator.userAgent }),
  });
}

export async function apiLoginOtpVerify(body: {
  email: string;
  code: string;
  deviceId: string;
  fingerprint: string;
  platform: string;
}): Promise<TokenPair> {
  return request<TokenPair>('/auth/login/otp-verify', {
    method: 'POST',
    body: JSON.stringify({ ...body, userAgent: navigator.userAgent }),
  });
}

export async function apiRefresh(): Promise<{ accessToken: string }> {
  return request<{ accessToken: string }>('/auth/refresh', { method: 'POST' });
}

export async function apiLogout(): Promise<void> {
  return request<void>('/auth/logout', { method: 'POST' });
}

export async function apiGetMe(): Promise<{
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  kycLevel: number;
}> {
  return request('/me');
}

// ── Wallet endpoints ───────────────────────────────────────────────────────

export interface WalletData {
  unallocatedKobo: string;
  virtualAccount: {
    accountNumber: string;
    bankName: string;
    bankCode: string;
  } | null;
}

export async function apiGetWallet(): Promise<WalletData> {
  return request<WalletData>('/wallet');
}

export async function apiAllocate(
  expenseId: string,
  amountKobo: string,
  idempotencyKey?: string,
): Promise<void> {
  return request<void>('/wallet/allocate', {
    method: 'POST',
    body: JSON.stringify({ expenseId, amountKobo, idempotencyKey }),
  });
}

export async function apiDeallocate(
  expenseId: string,
  amountKobo: string,
  idempotencyKey?: string,
): Promise<void> {
  return request<void>('/wallet/deallocate', {
    method: 'POST',
    body: JSON.stringify({ expenseId, amountKobo, idempotencyKey }),
  });
}

// ── Expense endpoints ──────────────────────────────────────────────────────

export interface ExpenseData {
  id: string;
  name: string;
  icon: string;
  isSystem: boolean;
  isDeletable: boolean;
  status: 'ACTIVE' | 'PAUSED' | 'EXPIRED';
  allocPeriodDays: number;
  cycleStartDate: string;
  balanceKobo: string;
  spentThisCycleKobo: string;
  dailyLimitKobo: string | null;
  totalLimitKobo: string | null;
  health: {
    health: 'healthy' | 'warning' | 'critical';
    pctSpent: number;
    pctElapsed: number;
    suggestedDailySpendKobo: string | null;
  };
}

export async function apiListExpenses(): Promise<ExpenseData[]> {
  return request<ExpenseData[]>('/expenses');
}

export async function apiGetExpense(id: string): Promise<ExpenseData> {
  return request<ExpenseData>(`/expenses/${id}`);
}

export async function apiCreateExpense(body: {
  name: string;
  icon: string;
  allocPeriodDays?: number;
  dailyLimitKobo?: string;
  totalLimitKobo?: string;
}): Promise<ExpenseData> {
  return request<ExpenseData>('/expenses', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function apiUpdateExpense(
  id: string,
  body: {
    name?: string;
    icon?: string;
    status?: 'ACTIVE' | 'PAUSED';
    allocPeriodDays?: number;
    dailyLimitKobo?: string | null;
    totalLimitKobo?: string | null;
  },
): Promise<ExpenseData> {
  return request<ExpenseData>(`/expenses/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function apiDeleteExpense(id: string): Promise<void> {
  return request<void>(`/expenses/${id}`, { method: 'DELETE' });
}

// ── Spend endpoints ────────────────────────────────────────────────────────

export interface ResolvedName {
  accountName: string;
  confidence: number;
}

export async function apiResolveName(
  accountNumber: string,
  bankCode: string,
): Promise<ResolvedName> {
  return request<ResolvedName>('/spend/resolve-name', {
    method: 'POST',
    body: JSON.stringify({ accountNumber, bankCode }),
  });
}

export interface SpendResponse {
  transactionId: string;
  status: 'pending' | 'success' | 'failed';
  providerRef: string;
}

export async function apiInitiateSpend(body: {
  expenseId: string;
  amountKobo: string;
  recipientAccount: string;
  recipientBank: string;
  recipientName: string;
  description: string;
  pin: string;
  idempotencyKey: string;
  /** Required when expenseId is the Tree expense — see TreeSummaryData.treeExpenseId */
  treeMemberId?: string;
}): Promise<SpendResponse> {
  return request<SpendResponse>('/spend', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// ── Activity endpoints ─────────────────────────────────────────────────────

export interface ActivityItem {
  id: string;
  type: 'FUNDING' | 'ALLOCATION' | 'SPEND' | 'BILL_PAYMENT' | 'REVERSAL';
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REVERSED';
  amountKobo: string;
  description: string;
  recipientName: string | null;
  recipientAccount: string | null;
  recipientBank: string | null;
  expenseId: string | null;
  expenseName: string | null;
  createdAt: string;
}

export interface ActivityPage {
  items: ActivityItem[];
  nextCursor: string | null;
}

// ── Bills endpoints ────────────────────────────────────────────────────────

export type BillCategory = 'airtime' | 'data' | 'cable' | 'streaming' | 'electricity' | 'betting';

export interface CustomerValidationResult {
  customerName: string;
  address?: string;
}

export async function apiValidateBillCustomer(
  category: BillCategory,
  billerCode: string,
  customerId: string,
): Promise<CustomerValidationResult> {
  return request<CustomerValidationResult>('/bills/validate-customer', {
    method: 'POST',
    body: JSON.stringify({ category, billerCode, customerId }),
  });
}

export interface BillPayResponse {
  providerRef: string;
  status: 'pending' | 'success' | 'failed';
  message?: string;
}

export async function apiPayBill(body: {
  category: BillCategory;
  billerCode: string;
  customerId: string;
  customerName: string;
  amountKobo: string;
  planCode?: string;
  description: string;
  pin: string;
  idempotencyKey: string;
}): Promise<BillPayResponse> {
  return request<BillPayResponse>('/bills/pay', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// ── KYC endpoints ─────────────────────────────────────────────────────────

export interface KycCheck {
  type: string;
  status: string;
  verifiedAt: string | null;
}

export interface KycStatus {
  kycLevel: number;
  dailyLimitKobo: string;
  checks: KycCheck[];
}

export async function apiGetKycStatus(): Promise<KycStatus> {
  return request<KycStatus>('/kyc/status');
}

export async function apiVerifyNin(nin: string): Promise<{ message: string; fullName: string; kycLevel: number }> {
  return request('/kyc/nin', { method: 'POST', body: JSON.stringify({ nin }) });
}

export async function apiSubmitLevel2(body: {
  address: string;
  city: string;
  state: string;
  postalCode?: string;
  dob: string;
  nextOfKinName: string;
  nextOfKinPhone: string;
  nextOfKinRelationship: string;
  occupation?: string;
  employerName?: string;
  incomeRange?: string;
}): Promise<{ message: string; kycLevel: number }> {
  return request('/kyc/level-2', { method: 'POST', body: JSON.stringify(body) });
}

export async function apiVerifyBvn(bvn: string): Promise<{ message: string; verified: boolean }> {
  return request('/kyc/bvn', { method: 'POST', body: JSON.stringify({ bvn }) });
}

export async function apiInitiateLiveness(): Promise<{ webUrl: string; reference: string }> {
  return request('/kyc/liveness/initiate', { method: 'POST' });
}

export async function apiRunPepCheck(): Promise<{ isPep: boolean }> {
  return request('/kyc/pep', { method: 'POST' });
}

// ── Savings endpoints ─────────────────────────────────────────────────────

export interface SavingsPlanData {
  id: string;
  name: string;
  targetKobo: string;
  balanceKobo: string;
  contributionAmountKobo: string;
  contributionFreqDays: number;
  linkedExpenseId: string | null;
  linkedExpenseName: string | null;
  /**
   * When true AND linkedExpenseId is null, maturity credits the wallet's
   * unallocated balance directly instead of auto-creating a destination
   * expense. Ignored if linkedExpenseId is set.
   */
  payoutToWallet: boolean;
  maturityDate: string;
  autoRenew: boolean;
  status: 'ACTIVE' | 'PAUSED' | 'MATURED' | 'CANCELLED';
  progressPct: number;
  nextContributionDate: string | null;
  lastContributedAt: string | null;
  createdAt: string;
}

export async function apiListSavingsPlans(): Promise<SavingsPlanData[]> {
  return request<SavingsPlanData[]>('/savings');
}

export async function apiCreateSavingsPlan(body: {
  name: string;
  targetKobo: string;
  contributionAmountKobo: string;
  contributionFreqDays: number;
  linkedExpenseId?: string;
  payoutToWallet?: boolean;
  maturityDate: string;
  autoRenew: boolean;
}): Promise<SavingsPlanData> {
  return request<SavingsPlanData>('/savings', { method: 'POST', body: JSON.stringify(body) });
}

export async function apiUpdateSavingsPlan(
  id: string,
  body: {
    name?: string;
    status?: 'ACTIVE' | 'PAUSED';
    autoRenew?: boolean;
    linkedExpenseId?: string | null;
    payoutToWallet?: boolean;
  },
): Promise<SavingsPlanData> {
  return request<SavingsPlanData>(`/savings/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
}

export async function apiCancelSavingsPlan(id: string, pin: string): Promise<{ refundedKobo: string }> {
  return request(`/savings/${id}`, { method: 'DELETE', body: JSON.stringify({ pin }) });
}

export async function apiContributeToSavings(
  id: string,
  body: { amountKobo: string; pin: string; idempotencyKey: string },
): Promise<SavingsPlanData> {
  return request<SavingsPlanData>(`/savings/${id}/contribute`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// ── Tree ──────────────────────────────────────────────────────────────────────

export interface TreeMemberData {
  id: string;
  name: string;
  relationship: string;
  allocatedKobo: string;
  spentKobo: string;
  remainingKobo: string;
  status: 'ACTIVE' | 'PAUSED';
  createdAt: string;
}

export interface TreeAllocatorData {
  id: string;
  allocatorName: string;
  allocatorRelationship: string;
  totalAllocatedKobo: string;
  lastAllocatedAt: string | null;
}

export interface TreeSummaryData {
  treeExpenseId: string;
  treeBalanceKobo: string;
  totalAllocatedKobo: string;
  totalSpentKobo: string;
  members: TreeMemberData[];
  allocators: TreeAllocatorData[];
}

export async function apiGetTreeSummary(): Promise<TreeSummaryData> {
  return request<TreeSummaryData>('/tree');
}

export async function apiAddTreeMember(body: {
  name: string;
  relationship: string;
  initialAllocationKobo?: string;
}): Promise<TreeMemberData> {
  return request<TreeMemberData>('/tree/members', { method: 'POST', body: JSON.stringify(body) });
}

export async function apiUpdateTreeMember(
  id: string,
  body: { name?: string; relationship?: string },
): Promise<TreeMemberData> {
  return request<TreeMemberData>(`/tree/members/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
}

export async function apiToggleTreeMember(id: string): Promise<TreeMemberData> {
  return request<TreeMemberData>(`/tree/members/${id}/toggle`, { method: 'POST' });
}

export async function apiAllocateToTreeMember(
  id: string,
  amountKobo: string,
): Promise<TreeMemberData> {
  return request<TreeMemberData>(`/tree/members/${id}/allocate`, {
    method: 'POST',
    body: JSON.stringify({ amountKobo }),
  });
}

export async function apiRecordIncomingTreeAllocation(body: {
  allocatorName: string;
  allocatorRelationship: string;
  amountKobo: string;
  allocatorId?: string;
}): Promise<TreeAllocatorData> {
  return request<TreeAllocatorData>('/tree/allocators', { method: 'POST', body: JSON.stringify(body) });
}

// ── Agent ─────────────────────────────────────────────────────────────────────

export interface AgentSettingsData {
  enabled: boolean;
  autoAllocate: boolean;
  autoFundBills: boolean;
  autoPayServices: boolean;
}

export interface AgentSuggestionData {
  id: string;
  type: 'REALLOCATE_EXPENSE' | 'ALLOCATE_UNALLOCATED' | 'BILL_REMINDER' | 'LINK_SAVINGS_EXPENSE';
  title: string;
  reason: string;
  impact: string;
  reversible: boolean;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXECUTED' | 'REVERSED';
  metadata: Record<string, string> | null;
  createdAt: string;
  executedAt: string | null;
  reversibilityDeadline: string | null;
}

export interface AgentActionData {
  id: string;
  type: string;
  description: string;
  amountKobo: string | null;
  reversible: boolean;
  reversibilityDeadline: string | null;
  reversedAt: string | null;
  createdAt: string;
}

export async function apiGetAgentSettings(): Promise<AgentSettingsData> {
  return request<AgentSettingsData>('/agent/settings');
}

export async function apiUpdateAgentSettings(body: Partial<AgentSettingsData>): Promise<AgentSettingsData> {
  return request<AgentSettingsData>('/agent/settings', { method: 'PATCH', body: JSON.stringify(body) });
}

export async function apiListAgentSuggestions(): Promise<AgentSuggestionData[]> {
  return request<AgentSuggestionData[]>('/agent/suggestions');
}

export async function apiGenerateAgentSuggestions(): Promise<{ created: number }> {
  return request<{ created: number }>('/agent/suggestions/generate', { method: 'POST' });
}

export async function apiApproveAgentSuggestion(id: string): Promise<AgentSuggestionData> {
  return request<AgentSuggestionData>(`/agent/suggestions/${id}/approve`, { method: 'POST' });
}

export async function apiRejectAgentSuggestion(id: string): Promise<AgentSuggestionData> {
  return request<AgentSuggestionData>(`/agent/suggestions/${id}/reject`, { method: 'POST' });
}

export async function apiListAgentActions(): Promise<AgentActionData[]> {
  return request<AgentActionData[]>('/agent/actions');
}

export async function apiReverseAgentAction(id: string): Promise<AgentActionData> {
  return request<AgentActionData>(`/agent/actions/${id}/reverse`, { method: 'POST' });
}

// ── Activity ──────────────────────────────────────────────────────────────────

export async function apiListActivity(
  type?: string,
  cursor?: string,
): Promise<ActivityPage> {
  const params = new URLSearchParams();
  if (type && type !== 'all') params.set('type', type);
  if (cursor) params.set('cursor', cursor);
  const qs = params.toString();
  return request<ActivityPage>(`/activity${qs ? `?${qs}` : ''}`);
}

// ── Rewards ───────────────────────────────────────────────────────────────────

export interface CashbackEventData {
  id: string;
  transactionId: string | null;
  amountKobo: string;
  type: 'BILL_CASHBACK' | 'REFERRAL_COMMISSION';
  redeemed: boolean;
  createdAt: string;
}

export interface RewardsStats {
  code: string | null;
  usageCount: number;
  totalEarnedKobo: string;
  unredeemedKobo: string;
  cashbackEvents: CashbackEventData[];
}

export interface ReferralCodeData {
  code: string;
  usageCount: number;
}

export async function apiGetRewardsStats(): Promise<RewardsStats> {
  return request<RewardsStats>('/rewards');
}

export async function apiGetReferralCode(): Promise<ReferralCodeData> {
  return request<ReferralCodeData>('/rewards/code');
}

export async function apiRedeemCashback(): Promise<{ redeemedKobo: string }> {
  return request<{ redeemedKobo: string }>('/rewards/redeem', { method: 'POST' });
}

export async function apiApplyReferralCode(code: string): Promise<{ message: string }> {
  return request<{ message: string }>('/rewards/apply-code', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

// ── Analytics ────────────────────────────────────────────────────────────────

export interface SpendingBreakdownItem {
  expenseId: string;
  name: string;
  icon: string;
  totalSpentKobo: string;
  pct: number;
}

export interface WeeklyBar {
  weekStart: string;
  weekEnd: string;
  totalSpentKobo: string;
}

export interface PeriodSummary {
  totalInKobo: string;
  totalOutKobo: string;
  topCategory: {
    expenseId: string;
    name: string;
    totalSpentKobo: string;
  } | null;
}

export async function apiGetSpendingBreakdown(periodDays = 30): Promise<SpendingBreakdownItem[]> {
  return request<SpendingBreakdownItem[]>(`/analytics/breakdown?period=${periodDays}`);
}

export async function apiGetWeeklyBars(weeks = 8): Promise<WeeklyBar[]> {
  return request<WeeklyBar[]>(`/analytics/weekly?weeks=${weeks}`);
}

export async function apiGetPeriodSummary(periodDays = 30): Promise<PeriodSummary> {
  return request<PeriodSummary>(`/analytics/summary?period=${periodDays}`);
}

// ── Notifications ─────────────────────────────────────────────────────────────

export interface NotificationData {
  id: string;
  title: string;
  body: string;
  type: 'DEPOSIT' | 'RED_ZONE' | 'SAVINGS_MATURITY' | 'AGENT_SUGGESTION' | 'BILL_DUE';
  refId: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationList {
  items: NotificationData[];
  unreadCount: number;
}

export async function apiGetNotifications(): Promise<NotificationList> {
  return request<NotificationList>('/notifications');
}

export async function apiMarkNotificationRead(id: string): Promise<NotificationData> {
  return request<NotificationData>(`/notifications/${id}/read`, { method: 'POST' });
}

export async function apiMarkAllNotificationsRead(): Promise<{ count: number }> {
  return request<{ count: number }>('/notifications/read-all', { method: 'POST' });
}

// ── Connections ───────────────────────────────────────────────────────────────

export interface ConnectionUser {
  id: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
}

export interface ConnectionData {
  id: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'BLOCKED';
  message: string | null;
  createdAt: string;
  updatedAt: string;
  user: ConnectionUser;
}

export interface ConnectionStatus {
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'BLOCKED' | null;
  connectionId: string | null;
  direction: 'sent' | 'received' | null;
}

export async function apiSearchUsers(query: string, limit = 20): Promise<{ users: ConnectionUser[] }> {
  return request<{ users: ConnectionUser[] }>(`/connections/search?q=${encodeURIComponent(query)}&limit=${limit}`);
}

export async function apiSendConnectionRequest(recipientId: string, message?: string): Promise<{ connection: ConnectionData }> {
  return request<{ connection: ConnectionData }>('/connections/request', {
    method: 'POST',
    body: JSON.stringify({ recipientId, message }),
  });
}

export async function apiAcceptConnection(connectionId: string): Promise<{ connection: ConnectionData }> {
  return request<{ connection: ConnectionData }>(`/connections/${connectionId}/accept`, { method: 'POST' });
}

export async function apiDeclineConnection(connectionId: string): Promise<{ connection: ConnectionData }> {
  return request<{ connection: ConnectionData }>(`/connections/${connectionId}/decline`, { method: 'POST' });
}

export async function apiCancelConnectionRequest(connectionId: string): Promise<{ message: string }> {
  return request<{ message: string }>(`/connections/${connectionId}/cancel`, { method: 'DELETE' });
}

export async function apiBlockUser(userId: string): Promise<{ connection: ConnectionData }> {
  return request<{ connection: ConnectionData }>('/connections/block', {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
}

export async function apiUnblockUser(connectionId: string): Promise<{ message: string }> {
  return request<{ message: string }>(`/connections/${connectionId}/unblock`, { method: 'DELETE' });
}

export async function apiGetConnections(): Promise<{ connections: ConnectionData[] }> {
  return request<{ connections: ConnectionData[] }>('/connections');
}

export async function apiGetPendingRequests(): Promise<{ requests: ConnectionData[] }> {
  return request<{ requests: ConnectionData[] }>('/connections/requests/received');
}

export async function apiGetSentRequests(): Promise<{ requests: ConnectionData[] }> {
  return request<{ requests: ConnectionData[] }>('/connections/requests/sent');
}

export async function apiGetBlockedUsers(): Promise<{ blocked: ConnectionData[] }> {
  return request<{ blocked: ConnectionData[] }>('/connections/blocked');
}

export async function apiGetConnectionStatus(userId: string): Promise<ConnectionStatus> {
  return request<ConnectionStatus>(`/connections/status/${userId}`);
}

// ── Social Links ───────────────────────────────────────────────────────────────

export type SocialPlatform = 'LINKEDIN' | 'X' | 'INSTAGRAM' | 'UPWORK';

export interface SocialLinkData {
  id: string;
  platform: SocialPlatform;
  platformUserId: string;
  username: string | null;
  profileUrl: string | null;
  isPublic: boolean;
}

export async function apiListSocialLinks(): Promise<{ links: SocialLinkData[] }> {
  return request<{ links: SocialLinkData[] }>('/connections/social-links');
}

export async function apiSaveSocialLink(body: {
  platform: SocialPlatform;
  profileUrl: string;
  username?: string;
}): Promise<{ link: SocialLinkData }> {
  return request<{ link: SocialLinkData }>('/connections/social-links', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function apiRemoveSocialLink(id: string): Promise<{ message: string }> {
  return request<{ message: string }>(`/connections/social-links/${id}`, { method: 'DELETE' });
}

// ── Session & Device Management ────────────────────────────────────────────────

export interface SessionData {
  id: string;
  deviceId: string;
  issuedAt: string;
  expiredAt: string;
  isCurrent: boolean;
}

export interface DeviceData {
  id: string;
  deviceId: string;
  platform: string;
  userAgent: string | null;
  lastSeen: string;
  trustedAt: string | null;
  isCurrent: boolean;
}

export async function apiGetSessions(): Promise<{ sessions: SessionData[] }> {
  return request<{ sessions: SessionData[] }>('/auth/sessions');
}

export async function apiRevokeSession(sessionId: string): Promise<void> {
  return request<void>(`/auth/sessions/${sessionId}/revoke`, { method: 'POST' });
}

export async function apiRevokeAllSessions(): Promise<void> {
  return request<void>('/auth/sessions/revoke-all', { method: 'POST' });
}

export async function apiGetDevices(): Promise<{ devices: DeviceData[] }> {
  return request<{ devices: DeviceData[] }>('/auth/devices');
}

export async function apiRevokeDevice(deviceId: string): Promise<void> {
  return request<void>(`/auth/devices/${deviceId}/revoke`, { method: 'POST' });
}

export async function apiTrustDevice(deviceId: string): Promise<void> {
  return request<void>(`/auth/devices/${deviceId}/trust`, { method: 'POST' });
}

// ── Support Tickets ───────────────────────────────────────────────────────────

export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TicketCategory = 'ACCOUNT' | 'TRANSACTION' | 'BILL_PAYMENT' | 'KYC' | 'SECURITY' | 'BUG' | 'FEATURE_REQUEST' | 'OTHER';

export interface TicketReply {
  id: string;
  message: string;
  isStaff: boolean;
  createdAt: string;
}

export interface TicketData {
  id: string;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  assignedTo: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  replyCount: number;
}

export interface TicketDetail extends TicketData {
  replies: TicketReply[];
}

export async function apiCreateTicket(
  subject: string,
  description: string,
  category: TicketCategory,
  priority?: TicketPriority,
): Promise<{ ticket: TicketData }> {
  return request<{ ticket: TicketData }>('/support/tickets', {
    method: 'POST',
    body: JSON.stringify({ subject, description, category, priority }),
  });
}

export async function apiGetTickets(): Promise<{ tickets: TicketData[] }> {
  return request<{ tickets: TicketData[] }>('/support/tickets');
}

export async function apiGetTicket(ticketId: string): Promise<{ ticket: TicketDetail }> {
  return request<{ ticket: TicketDetail }>(`/support/tickets/${ticketId}`);
}

export async function apiAddReply(ticketId: string, message: string): Promise<{ reply: TicketReply }> {
  return request<{ reply: TicketReply }>(`/support/tickets/${ticketId}/replies`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

export async function apiCloseTicket(ticketId: string): Promise<void> {
  return request<void>(`/support/tickets/${ticketId}/close`, { method: 'POST' });
}

// ── Agent Intelligence (Phase 13) ──────────────────────────────────────────────

export interface WeeklySummary {
  summary: string;
  insights: string[];
  recommendations: string[];
  riskAlerts: string[];
  nextWeekFocus: string;
  generatedAt: string;
}

export interface VoiceCommandResult {
  action: 'spend' | 'allocate' | 'query' | 'unknown';
  params: Record<string, string | number>;
  confidence: number;
  suggestedResponse: string;
}

export interface GoalRecommendation {
  goalName: string;
  recommendedMonthlyContribution: number;
  monthsToComplete: number;
  priority: 'high' | 'medium' | 'low';
  reasoning: string;
}

export async function apiGetWeeklySummary(): Promise<WeeklySummary> {
  return request<WeeklySummary>('/agent/weekly-summary');
}

export async function apiParseVoiceCommand(transcript: string): Promise<VoiceCommandResult> {
  return request<VoiceCommandResult>('/agent/voice-command', {
    method: 'POST',
    body: JSON.stringify({ transcript }),
  });
}

export async function apiGetGoalRecommendations(): Promise<{ recommendations: GoalRecommendation[] }> {
  return request<{ recommendations: GoalRecommendation[] }>('/agent/goal-recommendations');
}

// ── Settings ───────────────────────────────────────────────────────────────────

export interface ProfileData {
  id: string;
  email: string;
  phone: string;
  kycLevel: number;
  status: string;
  fullName: string | null;
  avatarUrl: string | null;
  gender: string | null;
  occupation: string | null;
}

export async function apiGetProfile(): Promise<ProfileData> {
  return request<ProfileData>('/settings/profile');
}

export async function apiUpdateProfile(body: {
  fullName?: string;
  avatarUrl?: string;
  gender?: string;
  occupation?: string;
}): Promise<ProfileData> {
  return request<ProfileData>('/settings/profile', { method: 'PATCH', body: JSON.stringify(body) });
}

export async function apiChangePin(currentPin: string, newPin: string): Promise<void> {
  return request<void>('/settings/pin/change', {
    method: 'POST',
    body: JSON.stringify({ currentPin, newPin }),
  });
}

export async function apiSetPin(pin: string, currentPassword: string): Promise<void> {
  return request<void>('/settings/pin/set', {
    method: 'POST',
    body: JSON.stringify({ pin, currentPassword }),
  });
}

export async function apiChangePassword(currentPassword: string, newPassword: string): Promise<void> {
  return request<void>('/settings/password/change', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export interface SettingsDeviceData {
  id: string;
  deviceId: string;
  platform: string;
  lastSeen: string;
  trustedAt: string | null;
  isCurrent: boolean;
}

export async function apiGetSettingsDevices(): Promise<SettingsDeviceData[]> {
  return request<SettingsDeviceData[]>('/settings/devices');
}

export async function apiRevokeSettingsDevice(deviceId: string): Promise<void> {
  return request<void>(`/settings/devices/${deviceId}`, { method: 'DELETE' });
}

export async function apiTrustSettingsDevice(deviceId: string): Promise<void> {
  return request<void>(`/settings/devices/${deviceId}/trust`, { method: 'POST' });
}

export interface SettingsSessionData {
  id: string;
  deviceId: string;
  issuedAt: string;
  expiredAt: string;
  platform: string;
  isCurrent: boolean;
}

export async function apiGetSettingsSessions(): Promise<SettingsSessionData[]> {
  return request<SettingsSessionData[]>('/settings/sessions');
}

export async function apiRevokeSettingsSession(sessionId: string): Promise<void> {
  return request<void>(`/settings/sessions/${sessionId}`, { method: 'DELETE' });
}

export async function apiRevokeAllOtherSessions(): Promise<{ count: number }> {
  return request<{ count: number }>('/settings/sessions/revoke-all-others', { method: 'POST' });
}

export async function apiRequestAccountClosure(password: string): Promise<void> {
  return request<void>('/settings/account/close', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}
