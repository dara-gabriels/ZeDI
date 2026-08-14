import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  Search,
  ChevronRight,
  HelpCircle,
  Lock,
  CreditCard,
  Users,
  Settings,
  MessageSquare,
  Phone,
} from 'lucide-react';

interface FAQItem {
  id: string;
  question: string;
  answer: string;
  category: string;
}

export function HelpSupportScreen() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const categories = [
    { icon: CreditCard, label: 'Payments & Transactions', count: 8 },
    { icon: Lock, label: 'Security & Account', count: 6 },
    { icon: Users, label: 'Tree Network', count: 5 },
    { icon: Settings, label: 'Settings & Features', count: 7 },
  ];

  const faqs: FAQItem[] = [
    {
      id: '1',
      question: 'How do I send money to someone?',
      answer:
        'Tap the Send button on your home screen, enter the recipient\'s User ID or phone number, enter the amount, and confirm. You can also send money from your wallet by tapping "Send Money".',
      category: 'Payments & Transactions',
    },
    {
      id: '2',
      question: 'What are the transaction limits?',
      answer:
        'Transaction limits vary by KYC level: Level 0 (₦10,000), Level 1 (₦50,000), Level 2 (₦200,000), Level 3 (₦500,000). Upgrade your KYC level to increase limits.',
      category: 'Payments & Transactions',
    },
    {
      id: '3',
      question: 'How do I reset my PIN?',
      answer:
        'Go to Settings > Security > Change PIN. You\'ll need to enter your current PIN first. If you\'ve forgotten your PIN, use the "Forgot PIN" option on the login screen.',
      category: 'Security & Account',
    },
    {
      id: '4',
      question: 'How does the Tree Network work?',
      answer:
        'The Tree Network lets you organize your connections into categories: Family, Parents, Siblings, Ideas, and Interests. This helps with spending permissions and family sharing features.',
      category: 'Tree Network',
    },
    {
      id: '5',
      question: 'Is my data secure?',
      answer:
        'Yes! We use bank-level encryption, biometric authentication, and follow CBN security guidelines. Your data is never shared without your consent.',
      category: 'Security & Account',
    },
  ];

  const filteredFAQs = faqs.filter((faq) =>
    faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
    faq.answer.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1614850523425-eec693b15af5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0 bg-background/75" />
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
            <h1>Help & Support</h1>
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for help..."
              className="w-full pl-10 pr-4 py-3 bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => navigate('/contact-support')}
              className="flex flex-col items-center gap-2 p-4 bg-card border border-border rounded-xl hover:border-primary transition-colors"
            >
              <div className="w-12 h-12 bg-primary/20 rounded-xl flex items-center justify-center">
                <MessageSquare className="w-6 h-6 text-primary" />
              </div>
              <span className="text-sm font-medium">Contact Us</span>
            </button>

            <button
              onClick={() => navigate('/contact-support')}
              className="flex flex-col items-center gap-2 p-4 bg-card border border-border rounded-xl hover:border-primary transition-colors"
            >
              <div className="w-12 h-12 bg-green-500/20 rounded-xl flex items-center justify-center">
                <Phone className="w-6 h-6 text-green-500" />
              </div>
              <span className="text-sm font-medium">Call Support</span>
            </button>
          </div>

          {/* Categories */}
          {!searchQuery && (
            <div className="space-y-3">
              <h3 className="font-bold">Browse by Category</h3>
              {categories.map((category) => {
                const Icon = category.icon;
                return (
                  <button
                    key={category.label}
                    className="w-full flex items-center justify-between p-4 bg-card border border-border rounded-xl hover:border-primary transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-primary/20 rounded-xl flex items-center justify-center">
                        <Icon className="w-5 h-5 text-primary" />
                      </div>
                      <div className="text-left">
                        <p className="font-medium">{category.label}</p>
                        <p className="text-xs text-muted-foreground">{category.count} articles</p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-muted-foreground" />
                  </button>
                );
              })}
            </div>
          )}

          {/* FAQs */}
          <div className="space-y-3">
            <h3 className="font-bold">
              {searchQuery ? 'Search Results' : 'Frequently Asked Questions'}
            </h3>

            {filteredFAQs.length === 0 ? (
              <div className="text-center py-8">
                <HelpCircle className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">No results found</p>
              </div>
            ) : (
              filteredFAQs.map((faq) => (
                <div
                  key={faq.id}
                  className="bg-card border border-border rounded-xl overflow-hidden"
                >
                  <button
                    onClick={() => setExpandedId(expandedId === faq.id ? null : faq.id)}
                    className="w-full flex items-center justify-between p-4 text-left hover:bg-accent transition-colors"
                  >
                    <div className="flex-1">
                      <p className="font-medium mb-1">{faq.question}</p>
                      <p className="text-xs text-muted-foreground">{faq.category}</p>
                    </div>
                    <ChevronRight
                      className={`w-5 h-5 text-muted-foreground transition-transform ${
                        expandedId === faq.id ? 'rotate-90' : ''
                      }`}
                    />
                  </button>
                  {expandedId === faq.id && (
                    <div className="px-4 pb-4 pt-2 border-t border-border">
                      <p className="text-sm text-muted-foreground">{faq.answer}</p>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Still Need Help */}
          <div className="bg-primary/10 border border-primary/20 rounded-xl p-4">
            <h4 className="font-medium mb-2">Still need help?</h4>
            <p className="text-sm text-muted-foreground mb-3">
              Our support team is here 24/7 to assist you
            </p>
            <div className="space-y-2">
              <button
                onClick={() => navigate('/support/tickets')}
                className="w-full py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors font-medium"
              >
                My Support Tickets
              </button>
              <button
                onClick={() => navigate('/contact-support')}
                className="w-full py-2 bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/80 transition-colors font-medium"
              >
                Contact Support
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
