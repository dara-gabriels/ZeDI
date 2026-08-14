import { useState, useEffect, useCallback } from 'react';
import { X, Plus, User, Pause, Play, ArrowDownCircle, ArrowUpCircle, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import {
  apiGetTreeSummary,
  apiAddTreeMember,
  apiToggleTreeMember,
  apiAllocateToTreeMember,
  type TreeSummaryData,
  type TreeMemberData,
  ApiError,
} from '../../lib/api';

interface TreeSheetProps {
  onClose: () => void;
}

function koboToNaira(kobo: string): string {
  return (Number(kobo) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function TreeSheet({ onClose }: TreeSheetProps) {
  const [summary, setSummary] = useState<TreeSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'members' | 'allocators'>('members');
  const [showAddMember, setShowAddMember] = useState(false);
  const [showAllocate, setShowAllocate] = useState<TreeMemberData | null>(null);

  // Add member form
  const [newName, setNewName] = useState('');
  const [newRelationship, setNewRelationship] = useState('');
  const [newInitialNaira, setNewInitialNaira] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  // Allocate form
  const [allocateNaira, setAllocateNaira] = useState('');
  const [allocating, setAllocating] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await apiGetTreeSummary();
      setSummary(data);
    } catch {
      toast.error('Failed to load Tree data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleToggle = async (member: TreeMemberData) => {
    try {
      const updated = await apiToggleTreeMember(member.id);
      setSummary((prev) =>
        prev
          ? {
              ...prev,
              members: prev.members.map((m) => (m.id === updated.id ? updated : m)),
            }
          : prev,
      );
      toast.success(`${member.name} ${updated.status === 'ACTIVE' ? 'resumed' : 'paused'}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to toggle member');
    }
  };

  const handleAddMember = async () => {
    if (!newName.trim() || !newRelationship.trim()) {
      toast.error('Name and relationship are required');
      return;
    }
    const initialKobo = newInitialNaira ? Math.round(Number(newInitialNaira) * 100) : 0;
    if (newInitialNaira && initialKobo <= 0) {
      toast.error('Initial allocation must be greater than zero');
      return;
    }
    setAddingMember(true);
    toast.loading('Adding member…', { id: 'add-member' });
    try {
      const member = await apiAddTreeMember({
        name: newName.trim(),
        relationship: newRelationship.trim(),
        initialAllocationKobo: initialKobo > 0 ? String(initialKobo) : undefined,
      });
      toast.success(`${member.name} added`, { id: 'add-member' });
      setShowAddMember(false);
      setNewName('');
      setNewRelationship('');
      setNewInitialNaira('');
      await refresh();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to add member';
      toast.error(msg, { id: 'add-member' });
    } finally {
      setAddingMember(false);
    }
  };

  const handleAllocate = async () => {
    if (!showAllocate) return;
    const kobo = Math.round(Number(allocateNaira) * 100);
    if (kobo <= 0) {
      toast.error('Amount must be greater than zero');
      return;
    }
    setAllocating(true);
    toast.loading('Allocating…', { id: 'allocate' });
    try {
      const updated = await apiAllocateToTreeMember(showAllocate.id, String(kobo));
      toast.success(`₦${koboToNaira(String(kobo))} allocated to ${showAllocate.name}`, { id: 'allocate' });
      setShowAllocate(null);
      setAllocateNaira('');
      setSummary((prev) =>
        prev
          ? {
              ...prev,
              members: prev.members.map((m) => (m.id === updated.id ? updated : m)),
            }
          : prev,
      );
      await refresh();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to allocate';
      toast.error(msg, { id: 'allocate' });
    } finally {
      setAllocating(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-50" onClick={onClose} />
      <div className="fixed inset-x-0 bottom-0 z-50 bg-card rounded-t-3xl max-h-[90vh] overflow-hidden">
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        >
          <div className="flex items-center justify-between p-4 border-b border-border">
            <h3>Tree Members</h3>
            <button onClick={onClose} className="p-2 hover:bg-accent rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="overflow-y-auto max-h-[80vh] pb-6">
            {loading ? (
              <div className="flex justify-center items-center py-16">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div className="p-4 space-y-6">
                {/* Summary */}
                <div className="bg-secondary rounded-2xl p-6">
                  <h4 className="mb-4">Tree Overview</h4>
                  <div className="grid grid-cols-2 gap-4 text-sm mb-4">
                    <div>
                      <p className="text-muted-foreground mb-1">Allocated by Me</p>
                      <p className="text-xl font-numeric">₦{koboToNaira(summary?.totalAllocatedKobo ?? '0')}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground mb-1">Total Spent</p>
                      <p className="text-xl font-numeric">₦{koboToNaira(summary?.totalSpentKobo ?? '0')}</p>
                    </div>
                  </div>
                  <div className="border-t border-border pt-4">
                    <button
                      onClick={() => setViewMode('allocators')}
                      className="w-full flex items-center justify-between p-3 bg-primary/10 border border-primary/20 rounded-xl hover:bg-primary/15 transition-colors"
                    >
                      <div className="text-left">
                        <p className="text-sm text-muted-foreground mb-1">Tree Balance</p>
                        <p className="text-xl font-numeric">₦{koboToNaira(summary?.treeBalanceKobo ?? '0')}</p>
                        <p className="text-xs text-primary mt-1">Tap to see who allocated to you</p>
                      </div>
                      <ArrowDownCircle className="w-5 h-5 text-primary" />
                    </button>
                  </div>
                </div>

                {/* View Toggle */}
                <div className="flex gap-2">
                  <button
                    onClick={() => setViewMode('members')}
                    className={`flex-1 py-2.5 rounded-xl text-sm transition-colors flex items-center justify-center gap-2 ${
                      viewMode === 'members'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                    }`}
                  >
                    <ArrowUpCircle className="w-4 h-4" />
                    My Allocations
                  </button>
                  <button
                    onClick={() => setViewMode('allocators')}
                    className={`flex-1 py-2.5 rounded-xl text-sm transition-colors flex items-center justify-center gap-2 ${
                      viewMode === 'allocators'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                    }`}
                  >
                    <ArrowDownCircle className="w-4 h-4" />
                    Received From
                  </button>
                </div>

                {/* Info banners */}
                {viewMode === 'members' && (
                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
                    <p className="text-sm text-muted-foreground mb-2">
                      Tree members are people you allocate money to. They spend from their allocation
                      independently while you maintain oversight.
                    </p>
                    <p className="text-xs text-primary font-medium">
                      Tree is an automated expense category and cannot be removed
                    </p>
                  </div>
                )}
                {viewMode === 'allocators' && (
                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
                    <p className="text-sm text-muted-foreground">
                      These are people who have allocated money to you. Funds land in your Tree Balance and
                      you can allocate them to your own tree members or spend from expenses.
                    </p>
                  </div>
                )}

                {/* Members list */}
                {viewMode === 'members' && (
                  <div className="space-y-3">
                    {(summary?.members ?? []).map((member) => {
                      const pctSpent =
                        Number(member.allocatedKobo) > 0
                          ? Math.min(100, (Number(member.spentKobo) / Number(member.allocatedKobo)) * 100)
                          : 0;
                      return (
                        <div key={member.id} className="bg-secondary rounded-2xl p-4">
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
                                <User className="w-6 h-6 text-primary" />
                              </div>
                              <div>
                                <h4 className="mb-0.5">{member.name}</h4>
                                <p className="text-sm text-muted-foreground">{member.relationship}</p>
                              </div>
                            </div>
                            <button
                              onClick={() => handleToggle(member)}
                              className={`p-2 rounded-lg transition-colors ${
                                member.status === 'ACTIVE'
                                  ? 'bg-primary/10 text-primary hover:bg-primary/20'
                                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
                              }`}
                              title={member.status === 'ACTIVE' ? 'Pause member' : 'Resume member'}
                            >
                              {member.status === 'ACTIVE' ? (
                                <Pause className="w-4 h-4" />
                              ) : (
                                <Play className="w-4 h-4" />
                              )}
                            </button>
                          </div>

                          <div className="space-y-2 mb-3">
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">Allocated</span>
                              <span className="font-numeric">₦{koboToNaira(member.allocatedKobo)}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">Spent</span>
                              <span className="font-numeric text-primary">₦{koboToNaira(member.spentKobo)}</span>
                            </div>
                            <div className="flex justify-between text-sm font-medium">
                              <span>Remaining</span>
                              <span className="font-numeric">₦{koboToNaira(member.remainingKobo)}</span>
                            </div>
                          </div>

                          <div className="mb-3">
                            <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                              <div
                                className="h-full bg-primary transition-all duration-300"
                                style={{ width: `${pctSpent}%` }}
                              />
                            </div>
                          </div>

                          <button
                            onClick={() => {
                              setShowAllocate(member);
                              setAllocateNaira('');
                            }}
                            disabled={member.status === 'PAUSED'}
                            className="w-full py-2 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
                          >
                            Allocate More
                          </button>
                        </div>
                      );
                    })}

                    {summary?.members.length === 0 && (
                      <p className="text-center text-sm text-muted-foreground py-6">
                        No tree members yet. Add someone below.
                      </p>
                    )}
                  </div>
                )}

                {/* Allocators list */}
                {viewMode === 'allocators' && (
                  <div className="space-y-3">
                    {(summary?.allocators ?? []).map((allocator) => (
                      <div key={allocator.id} className="bg-secondary rounded-2xl p-4">
                        <div className="flex items-center gap-3 mb-3">
                          <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
                            <User className="w-6 h-6 text-primary" />
                          </div>
                          <div className="flex-1">
                            <h4 className="mb-0.5">{allocator.allocatorName}</h4>
                            <p className="text-sm text-muted-foreground">{allocator.allocatorRelationship}</p>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Total Allocated to Me</span>
                            <span className="font-numeric text-primary">
                              ₦{koboToNaira(allocator.totalAllocatedKobo)}
                            </span>
                          </div>
                          {allocator.lastAllocatedAt && (
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">Last Allocation</span>
                              <span className="text-xs">
                                {new Date(allocator.lastAllocatedAt).toLocaleDateString('en-NG', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {summary?.allocators.length === 0 && (
                      <p className="text-center text-sm text-muted-foreground py-6">
                        No one has allocated to you yet.
                      </p>
                    )}
                  </div>
                )}

                {/* Add Member button + form */}
                {viewMode === 'members' && !showAddMember && (
                  <button
                    onClick={() => setShowAddMember(true)}
                    className="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed border-border rounded-xl hover:border-primary hover:bg-primary/5 transition-colors"
                  >
                    <Plus className="w-5 h-5" />
                    <span>Add Tree Member</span>
                  </button>
                )}

                {viewMode === 'members' && showAddMember && (
                  <div className="bg-secondary rounded-2xl p-6 space-y-4">
                    <h4>Add New Member</h4>
                    <div>
                      <label className="block text-sm text-muted-foreground mb-2">
                        Name <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="Enter name"
                        className="w-full px-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-muted-foreground mb-2">
                        Relationship <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={newRelationship}
                        onChange={(e) => setNewRelationship(e.target.value)}
                        placeholder="e.g., Son, Daughter, Spouse"
                        className="w-full px-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-muted-foreground mb-2">
                        Initial Allocation (₦) — optional
                      </label>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">₦</span>
                        <input
                          type="number"
                          value={newInitialNaira}
                          onChange={(e) => setNewInitialNaira(e.target.value)}
                          placeholder="0"
                          min="0"
                          className="w-full pl-8 pr-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring font-numeric"
                        />
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <button
                        onClick={() => {
                          setShowAddMember(false);
                          setNewName('');
                          setNewRelationship('');
                          setNewInitialNaira('');
                        }}
                        className="flex-1 py-3 bg-background border border-border rounded-xl hover:bg-accent transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleAddMember}
                        disabled={addingMember}
                        className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50"
                      >
                        {addingMember ? 'Adding…' : 'Add Member'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* Allocate modal */}
      {showAllocate && (
        <>
          <div className="fixed inset-0 bg-black/60 z-[60]" onClick={() => setShowAllocate(null)} />
          <div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-[70] bg-card rounded-2xl p-6 space-y-4 max-w-sm mx-auto">
            <h4>Allocate to {showAllocate.name}</h4>
            <p className="text-sm text-muted-foreground">
              Tree balance: <span className="font-numeric font-medium">₦{koboToNaira(summary?.treeBalanceKobo ?? '0')}</span>
            </p>
            <div>
              <label className="block text-sm text-muted-foreground mb-2">Amount (₦)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">₦</span>
                <input
                  type="number"
                  value={allocateNaira}
                  onChange={(e) => setAllocateNaira(e.target.value)}
                  placeholder="0"
                  min="1"
                  autoFocus
                  className="w-full pl-8 pr-4 py-3 bg-secondary border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring font-numeric"
                />
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowAllocate(null)}
                className="flex-1 py-3 bg-secondary rounded-xl hover:bg-secondary/80 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleAllocate}
                disabled={allocating}
                className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {allocating ? 'Allocating…' : 'Confirm'}
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
