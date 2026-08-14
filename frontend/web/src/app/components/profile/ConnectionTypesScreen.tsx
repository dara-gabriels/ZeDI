import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  Users,
  UserPlus,
  Heart,
  Home,
  Lightbulb,
  Star,
  Trash2,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';

type ConnectionType = 'family' | 'parents' | 'siblings' | 'ideas' | 'interests';

interface Connection {
  id: string;
  name: string;
  userId: string;
  type: ConnectionType;
}

export function ConnectionTypesScreen() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<ConnectionType>('family');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newConnectionUserId, setNewConnectionUserId] = useState('');

  // Mock connections data (in real app, load from backend)
  const [connections, setConnections] = useState<Connection[]>([
    { id: '1', name: 'Jane Doe', userId: '@janedoe123', type: 'family' },
    { id: '2', name: 'John Smith', userId: '@johnsmith', type: 'parents' },
    { id: '3', name: 'Sarah Wilson', userId: '@sarahw', type: 'siblings' },
  ]);

  const tabs: { type: ConnectionType; label: string; icon: any; color: string }[] = [
    { type: 'family', label: 'Family', icon: Home, color: '#4783EF' },
    { type: 'parents', label: 'Parents', icon: Heart, color: '#8523EC' },
    { type: 'siblings', label: 'Siblings', icon: Users, color: '#10B981' },
    { type: 'ideas', label: 'Ideas', icon: Lightbulb, color: '#F59E0B' },
    { type: 'interests', label: 'Interests', icon: Star, color: '#EC4899' },
  ];

  const currentTab = tabs.find((t) => t.type === activeTab)!;
  const filteredConnections = connections.filter(
    (c) =>
      c.type === activeTab &&
      (c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.userId.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleAddConnection = () => {
    if (!newConnectionUserId || newConnectionUserId.length < 3) {
      toast.error('Please enter a valid User ID');
      return;
    }

    // Simulate API call
    const newConnection: Connection = {
      id: Date.now().toString(),
      name: 'New User', // In real app, fetch from API
      userId: newConnectionUserId.startsWith('@') ? newConnectionUserId : `@${newConnectionUserId}`,
      type: activeTab,
    };

    setConnections([...connections, newConnection]);
    toast.success(`Added to ${currentTab.label}!`);
    setShowAddModal(false);
    setNewConnectionUserId('');
  };

  const handleRemoveConnection = (id: string) => {
    setConnections(connections.filter((c) => c.id !== id));
    toast.success('Connection removed');
  };

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1635776063043-ab23b4c226f6?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm pointer-events-none"></div>
      <div className="relative z-10 min-h-screen">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4">
        <div className="max-w-lg mx-auto flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2 hover:bg-accent rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1>Tree & Connections</h1>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
        {/* Info Card */}
        <div className="bg-primary/10 border border-primary/20 rounded-xl p-4">
          <p className="text-sm text-foreground">
            Organize your connections by relationship type. This helps with spending permissions,
            family sharing, and building your social network on ZeDI.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.type;
            return (
              <button
                key={tab.type}
                onClick={() => setActiveTab(tab.type)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary hover:bg-secondary/80'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                <span className="text-xs opacity-70">
                  ({connections.filter((c) => c.type === tab.type).length})
                </span>
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${currentTab.label.toLowerCase()}...`}
            className="w-full pl-10 pr-4 py-3 bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        {/* Add Button */}
        <button
          onClick={() => setShowAddModal(true)}
          className="w-full flex items-center justify-center gap-2 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors font-medium"
        >
          <UserPlus className="w-5 h-5" />
          Add to {currentTab.label}
        </button>

        {/* Connections List */}
        <div className="space-y-3">
          {filteredConnections.length === 0 ? (
            <div className="text-center py-12">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-3"
                style={{ backgroundColor: `${currentTab.color}20` }}
              >
                <currentTab.icon className="w-8 h-8" style={{ color: currentTab.color }} />
              </div>
              <p className="text-sm text-muted-foreground">
                No connections in {currentTab.label} yet
              </p>
            </div>
          ) : (
            filteredConnections.map((connection) => (
              <div
                key={connection.id}
                className="flex items-center justify-between p-4 bg-card border border-border rounded-xl"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: `${currentTab.color}20` }}
                  >
                    <currentTab.icon className="w-5 h-5" style={{ color: currentTab.color }} />
                  </div>
                  <div>
                    <p className="font-medium">{connection.name}</p>
                    <p className="text-sm text-muted-foreground">{connection.userId}</p>
                  </div>
                </div>
                <button
                  onClick={() => handleRemoveConnection(connection.id)}
                  className="p-2 hover:bg-red-500/10 text-red-500 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-card border border-border rounded-2xl p-6 max-w-md w-full">
            <h3 className="font-bold text-lg mb-4">Add to {currentTab.label}</h3>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-2 block">User ID / Handle</label>
                <input
                  type="text"
                  value={newConnectionUserId}
                  onChange={(e) => setNewConnectionUserId(e.target.value)}
                  placeholder="@username"
                  className="w-full px-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20"
                  autoFocus
                />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowAddModal(false);
                    setNewConnectionUserId('');
                  }}
                  className="flex-1 py-3 bg-secondary hover:bg-secondary/80 rounded-xl transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddConnection}
                  className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors font-medium"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
