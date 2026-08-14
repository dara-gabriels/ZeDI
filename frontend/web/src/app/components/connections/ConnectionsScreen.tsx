import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  Search,
  UserPlus,
  Check,
  X,
  Ban,
  User,
  Loader2,
  Clock,
  Users,
  Shield,
  MessageSquare,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  apiGetConnections,
  apiGetPendingRequests,
  apiGetSentRequests,
  apiGetBlockedUsers,
  apiSearchUsers,
  apiSendConnectionRequest,
  apiAcceptConnection,
  apiDeclineConnection,
  apiCancelConnectionRequest,
  apiBlockUser,
  apiUnblockUser,
  ConnectionData,
  ConnectionUser,
} from '../../lib/api';

type TabType = 'connections' | 'requests' | 'sent' | 'blocked';

export function ConnectionsScreen() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabType>('connections');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ConnectionUser[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [connections, setConnections] = useState<ConnectionData[]>([]);
  const [pendingRequests, setPendingRequests] = useState<ConnectionData[]>([]);
  const [sentRequests, setSentRequests] = useState<ConnectionData[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<ConnectionData[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, [activeTab]);

  useEffect(() => {
    if (searchQuery.length >= 2) {
      performSearch();
    } else {
      setSearchResults([]);
    }
  }, [searchQuery]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      switch (activeTab) {
        case 'connections':
          const connRes = await apiGetConnections();
          setConnections(connRes.connections);
          break;
        case 'requests':
          const reqRes = await apiGetPendingRequests();
          setPendingRequests(reqRes.requests);
          break;
        case 'sent':
          const sentRes = await apiGetSentRequests();
          setSentRequests(sentRes.requests);
          break;
        case 'blocked':
          const blockedRes = await apiGetBlockedUsers();
          setBlockedUsers(blockedRes.blocked);
          break;
      }
    } catch (err) {
      toast.error('Failed to load connections');
    } finally {
      setIsLoading(false);
    }
  };

  const performSearch = async () => {
    setIsSearching(true);
    try {
      const res = await apiSearchUsers(searchQuery, 10);
      setSearchResults(res.users);
    } catch {
      // silently fail
    } finally {
      setIsSearching(false);
    }
  };

  const handleSendRequest = async (userId: string) => {
    setActionLoading(userId);
    try {
      await apiSendConnectionRequest(userId);
      toast.success('Connection request sent');
      setSearchResults((prev: ConnectionUser[]) => prev.filter((u: ConnectionUser) => u.id !== userId));
    } catch (err) {
      toast.error('Failed to send request');
    } finally {
      setActionLoading(null);
    }
  };

  const handleAccept = async (connectionId: string) => {
    setActionLoading(connectionId);
    try {
      await apiAcceptConnection(connectionId);
      toast.success('Connection accepted');
      setPendingRequests((prev) => prev.filter((r) => r.id !== connectionId));
      loadData();
    } catch {
      toast.error('Failed to accept connection');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDecline = async (connectionId: string) => {
    setActionLoading(connectionId);
    try {
      await apiDeclineConnection(connectionId);
      toast.success('Request declined');
      setPendingRequests((prev) => prev.filter((r) => r.id !== connectionId));
    } catch {
      toast.error('Failed to decline request');
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancel = async (connectionId: string) => {
    setActionLoading(connectionId);
    try {
      await apiCancelConnectionRequest(connectionId);
      toast.success('Request cancelled');
      setSentRequests((prev: ConnectionData[]) => prev.filter((r: ConnectionData) => r.id !== connectionId));
    } catch {
      toast.error('Failed to cancel request');
    } finally {
      setActionLoading(null);
    }
  };

  const handleBlock = async (userId: string) => {
    setActionLoading(userId);
    try {
      await apiBlockUser(userId);
      toast.success('User blocked');
      loadData();
    } catch {
      toast.error('Failed to block user');
    } finally {
      setActionLoading(null);
    }
  };

  const handleUnblock = async (connectionId: string) => {
    setActionLoading(connectionId);
    try {
      await apiUnblockUser(connectionId);
      toast.success('User unblocked');
      setBlockedUsers((prev: ConnectionData[]) => prev.filter((b: ConnectionData) => b.id !== connectionId));
    } catch {
      toast.error('Failed to unblock user');
    } finally {
      setActionLoading(null);
    }
  };

  const renderUserAvatar = (user: ConnectionUser) => (
    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
      {user.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt={user.name || user.email}
          className="w-full h-full rounded-full object-cover"
        />
      ) : (
        <User className="w-5 h-5 text-primary" />
      )}
    </div>
  );

  const renderUserInfo = (user: ConnectionUser) => (
    <div className="min-w-0 flex-1">
      <p className="font-medium truncate">{user.name || 'Unnamed User'}</p>
      <p className="text-sm text-muted-foreground truncate">{user.email}</p>
    </div>
  );

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1557683316-973673baf926?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm pointer-events-none" />
      <div className="relative z-10 min-h-screen">
        {/* Header */}
        <div className="bg-card border-b border-border px-4 py-4">
          <div className="max-w-lg mx-auto">
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate(-1)}
                className="p-2 -ml-2 hover:bg-secondary rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-xl font-bold">Connections</h1>
            </div>
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search users by email or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
            {isSearching && (
              <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />
            )}
          </div>

          {/* Search Results */}
          {searchResults.length > 0 && (
            <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-medium text-muted-foreground mb-3">
                Search Results
              </h3>
              {searchResults.map((user: ConnectionUser) => (
                <div key={user.id} className="flex items-center gap-3">
                  {renderUserAvatar(user)}
                  {renderUserInfo(user)}
                  <button
                    onClick={() => handleSendRequest(user.id)}
                    disabled={actionLoading === user.id}
                    className="p-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
                  >
                    {actionLoading === user.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Tabs */}
          <div className="flex gap-2 overflow-x-auto pb-2">
            {[
              { id: 'connections', label: 'Connections', icon: Users },
              { id: 'requests', label: 'Requests', icon: Clock },
              { id: 'sent', label: 'Sent', icon: MessageSquare },
              { id: 'blocked', label: 'Blocked', icon: Shield },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id as TabType);
                  setSearchQuery('');
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                }`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </button>
            ))}
          </div>

          {/* Content */}
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-3">
              {activeTab === 'connections' && connections.length === 0 && (
                <div className="text-center py-12">
                  <Users className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground">No connections yet</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Search for users above to connect
                  </p>
                </div>
              )}

              {activeTab === 'connections' &&
                connections.map((conn: ConnectionData) => (
                  <div
                    key={conn.id}
                    className="bg-card border border-border rounded-xl p-4"
                  >
                    <div className="flex items-center gap-3">
                      {renderUserAvatar(conn.user)}
                      {renderUserInfo(conn.user)}
                      <button
                        onClick={() => handleBlock(conn.user.id)}
                        disabled={actionLoading === conn.user.id}
                        className="p-2 hover:bg-destructive/10 text-destructive rounded-lg transition-colors"
                        title="Block user"
                      >
                        {actionLoading === conn.user.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Ban className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}

              {activeTab === 'requests' && pendingRequests.length === 0 && (
                <div className="text-center py-12">
                  <Clock className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground">No pending requests</p>
                </div>
              )}

              {activeTab === 'requests' &&
                pendingRequests.map((req: ConnectionData) => (
                  <div
                    key={req.id}
                    className="bg-card border border-border rounded-xl p-4"
                  >
                    <div className="flex items-start gap-3">
                      {renderUserAvatar(req.user)}
                      <div className="min-w-0 flex-1">
                        {renderUserInfo(req.user)}
                        {req.message && (
                          <p className="text-sm text-muted-foreground mt-1 bg-secondary/50 p-2 rounded-lg">
                            "{req.message}"
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleAccept(req.id)}
                          disabled={actionLoading === req.id}
                          className="p-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
                        >
                          {actionLoading === req.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          onClick={() => handleDecline(req.id)}
                          disabled={actionLoading === req.id}
                          className="p-2 bg-destructive/10 text-destructive rounded-lg hover:bg-destructive/20 transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

              {activeTab === 'sent' && sentRequests.length === 0 && (
                <div className="text-center py-12">
                  <MessageSquare className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground">No sent requests</p>
                </div>
              )}

              {activeTab === 'sent' &&
                sentRequests.map((req: ConnectionData) => (
                  <div
                    key={req.id}
                    className="bg-card border border-border rounded-xl p-4"
                  >
                    <div className="flex items-center gap-3">
                      {renderUserAvatar(req.user)}
                      {renderUserInfo(req.user)}
                      <button
                        onClick={() => handleCancel(req.id)}
                        disabled={actionLoading === req.id}
                        className="px-3 py-1.5 text-sm bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/80 transition-colors"
                      >
                        {actionLoading === req.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          'Cancel'
                        )}
                      </button>
                    </div>
                  </div>
                ))}

              {activeTab === 'blocked' && blockedUsers.length === 0 && (
                <div className="text-center py-12">
                  <Shield className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground">No blocked users</p>
                </div>
              )}

              {activeTab === 'blocked' &&
                blockedUsers.map((blocked: ConnectionData) => (
                  <div
                    key={blocked.id}
                    className="bg-card border border-border rounded-xl p-4"
                  >
                    <div className="flex items-center gap-3">
                      {renderUserAvatar(blocked.user)}
                      {renderUserInfo(blocked.user)}
                      <button
                        onClick={() => handleUnblock(blocked.id)}
                        disabled={actionLoading === blocked.id}
                        className="px-3 py-1.5 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
                      >
                        {actionLoading === blocked.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          'Unblock'
                        )}
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
