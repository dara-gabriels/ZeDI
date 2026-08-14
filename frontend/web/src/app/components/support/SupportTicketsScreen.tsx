import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  Plus,
  MessageSquare,
  Clock,
  CheckCircle,
  XCircle,
  Loader2,
  AlertCircle,
  Send,
  ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  apiGetTickets,
  apiGetTicket,
  apiCreateTicket,
  apiAddReply,
  apiCloseTicket,
  type TicketData,
  type TicketDetail,
  type TicketCategory,
  type TicketPriority,
} from '../../../lib/api';

type View = 'list' | 'detail' | 'create';

const categoryLabels: Record<TicketCategory, string> = {
  ACCOUNT: 'Account',
  TRANSACTION: 'Transaction',
  BILL_PAYMENT: 'Bill Payment',
  KYC: 'KYC/Verification',
  SECURITY: 'Security',
  BUG: 'Bug Report',
  FEATURE_REQUEST: 'Feature Request',
  OTHER: 'Other',
};

const statusConfig = {
  OPEN: { icon: MessageSquare, color: 'text-blue-500', bg: 'bg-blue-500/10', label: 'Open' },
  IN_PROGRESS: { icon: Clock, color: 'text-yellow-500', bg: 'bg-yellow-500/10', label: 'In Progress' },
  RESOLVED: { icon: CheckCircle, color: 'text-green-500', bg: 'bg-green-500/10', label: 'Resolved' },
  CLOSED: { icon: XCircle, color: 'text-gray-500', bg: 'bg-gray-500/10', label: 'Closed' },
};

const priorityLabels: Record<TicketPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

export function SupportTicketsScreen() {
  const navigate = useNavigate();
  const [view, setView] = useState<View>('list');
  const [tickets, setTickets] = useState<TicketData[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<TicketDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingReply, setIsSendingReply] = useState(false);

  // Create form state
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TicketCategory>('OTHER');
  const [priority, setPriority] = useState<TicketPriority>('MEDIUM');

  // Reply state
  const [replyMessage, setReplyMessage] = useState('');

  useEffect(() => {
    if (view === 'list') {
      loadTickets();
    }
  }, [view]);

  const loadTickets = async () => {
    setIsLoading(true);
    try {
      const res = await apiGetTickets();
      setTickets(res.tickets);
    } catch {
      toast.error('Failed to load tickets');
    } finally {
      setIsLoading(false);
    }
  };

  const loadTicketDetail = async (ticketId: string) => {
    setIsLoading(true);
    try {
      const res = await apiGetTicket(ticketId);
      setSelectedTicket(res.ticket);
      setView('detail');
    } catch {
      toast.error('Failed to load ticket details');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      toast.error('Please fill in all fields');
      return;
    }

    setIsSubmitting(true);
    try {
      await apiCreateTicket(subject, description, category, priority);
      toast.success('Ticket created successfully');
      setSubject('');
      setDescription('');
      setCategory('OTHER');
      setPriority('MEDIUM');
      setView('list');
    } catch {
      toast.error('Failed to create ticket');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendReply = async () => {
    if (!replyMessage.trim() || !selectedTicket) return;

    setIsSendingReply(true);
    try {
      await apiAddReply(selectedTicket.id, replyMessage);
      toast.success('Reply sent');
      setReplyMessage('');
      // Reload ticket detail
      await loadTicketDetail(selectedTicket.id);
    } catch {
      toast.error('Failed to send reply');
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleCloseTicket = async () => {
    if (!selectedTicket) return;
    if (!confirm('Are you sure you want to close this ticket?')) return;

    try {
      await apiCloseTicket(selectedTicket.id);
      toast.success('Ticket closed');
      setView('list');
    } catch {
      toast.error('Failed to close ticket');
    }
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleString();
  };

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
          <div className="max-w-lg mx-auto flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => view === 'list' ? navigate(-1) : setView('list')}
                className="p-2 hover:bg-accent rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-xl font-bold">
                {view === 'create' ? 'New Ticket' : view === 'detail' ? 'Ticket Details' : 'Support Tickets'}
              </h1>
            </div>
            {view === 'list' && (
              <button
                onClick={() => setView('create')}
                className="p-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
              >
                <Plus className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6">
          {view === 'list' && (
            <>
              {isLoading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
                </div>
              ) : tickets.length === 0 ? (
                <div className="text-center py-12">
                  <MessageSquare className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground mb-2">No tickets yet</p>
                  <p className="text-sm text-muted-foreground mb-4">Create a ticket to get support</p>
                  <button
                    onClick={() => setView('create')}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
                  >
                    Create Ticket
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {tickets.map((ticket: TicketData) => {
                    const status = statusConfig[ticket.status];
                    const StatusIcon = status.icon;
                    return (
                      <button
                        key={ticket.id}
                        onClick={() => loadTicketDetail(ticket.id)}
                        className="w-full bg-card border border-border rounded-xl p-4 text-left hover:border-primary/50 transition-colors"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1 min-w-0">
                            <h3 className="font-medium truncate">{ticket.subject}</h3>
                            <p className="text-sm text-muted-foreground">{categoryLabels[ticket.category]}</p>
                          </div>
                          <div className={`flex items-center gap-1 px-2 py-1 rounded-full ${status.bg} ${status.color}`}>
                            <StatusIcon className="w-3 h-3" />
                            <span className="text-xs">{status.label}</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between mt-3 text-sm text-muted-foreground">
                          <span>{ticket.replyCount} replies</span>
                          <span>{formatDate(ticket.createdAt)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {view === 'create' && (
            <form onSubmit={handleCreateTicket} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief description of your issue"
                  className="w-full px-4 py-3 bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TicketCategory)}
                  className="w-full px-4 py-3 bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50"
                >
                  {Object.entries(categoryLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TicketPriority)}
                  className="w-full px-4 py-3 bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50"
                >
                  {Object.entries(priorityLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your issue in detail..."
                  rows={5}
                  className="w-full px-4 py-3 bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Submit Ticket
              </button>
            </form>
          )}

          {view === 'detail' && selectedTicket && (
            <div className="space-y-4">
              {/* Ticket Header */}
              <div className="bg-card border border-border rounded-xl p-4">
                <div className="flex items-start justify-between mb-3">
                  <h2 className="font-medium">{selectedTicket.subject}</h2>
                  {selectedTicket.status !== 'CLOSED' && (
                    <button
                      onClick={handleCloseTicket}
                      className="text-sm text-destructive hover:underline"
                    >
                      Close Ticket
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span>{categoryLabels[selectedTicket.category as TicketCategory]}</span>
                  <span>•</span>
                  <span>{priorityLabels[selectedTicket.priority as TicketPriority]}</span>
                  <span>•</span>
                  <span>{formatDate(selectedTicket.createdAt)}</span>
                </div>
                <p className="mt-3 text-sm">{selectedTicket.description}</p>
              </div>

              {/* Replies */}
              <div className="space-y-3">
                {selectedTicket.replies.length === 0 ? (
                  <p className="text-center text-muted-foreground py-4">No replies yet</p>
                ) : (
                  selectedTicket.replies.map((reply: { id: string; message: string; isStaff: boolean; createdAt: string }) => (
                    <div
                      key={reply.id}
                      className={`p-4 rounded-xl ${
                        reply.isStaff
                          ? 'bg-primary/10 border border-primary/20'
                          : 'bg-secondary'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`text-xs font-medium ${reply.isStaff ? 'text-primary' : 'text-muted-foreground'}`}>
                          {reply.isStaff ? 'Support Team' : 'You'}
                        </span>
                        <span className="text-xs text-muted-foreground">{formatDate(reply.createdAt)}</span>
                      </div>
                      <p className="text-sm">{reply.message}</p>
                    </div>
                  ))
                )}
              </div>

              {/* Reply Input */}
              {selectedTicket.status !== 'CLOSED' && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={replyMessage}
                    onChange={(e) => setReplyMessage(e.target.value)}
                    placeholder="Type your reply..."
                    className="flex-1 px-4 py-3 bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                  <button
                    onClick={handleSendReply}
                    disabled={!replyMessage.trim() || isSendingReply}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50"
                  >
                    {isSendingReply ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
