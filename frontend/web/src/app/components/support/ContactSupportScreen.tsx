import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  MessageSquare,
  Phone,
  Mail,
  Twitter,
  Send,
  CheckCircle,
} from 'lucide-react';
import { toast } from 'sonner';

export function ContactSupportScreen() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [isSending, setIsSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleChange = (field: string, value: string) => {
    setFormData({ ...formData, [field]: value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name || !formData.email || !formData.subject || !formData.message) {
      toast.error('Please fill in all fields');
      return;
    }

    setIsSending(true);
    toast.loading('Sending message...', { id: 'contact-support' });

    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 2000));

    setIsSending(false);
    setSubmitted(true);
    toast.success('Message sent! We\'ll respond within 24 hours.', { id: 'contact-support' });
  };

  const contactMethods = [
    {
      icon: Phone,
      label: 'Phone Support',
      value: '+234 800 ZEDI (9334)',
      subtitle: 'Available 24/7',
      action: 'tel:+2348009334',
      color: '#10B981',
    },
    {
      icon: Mail,
      label: 'Email Us',
      value: 'support@zedi.com',
      subtitle: 'Response within 24 hours',
      action: 'mailto:support@zedi.com',
      color: '#4783EF',
    },
    {
      icon: Twitter,
      label: 'Twitter',
      value: '@ZeDI_Support',
      subtitle: 'DM us for quick help',
      action: 'https://twitter.com/ZeDI_Support',
      color: '#1DA1F2',
    },
  ];

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1689005047173-b43ff68072ed?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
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
            <h1>Contact Support</h1>
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
          {!submitted ? (
            <>
              {/* Contact Methods */}
              <div className="space-y-3">
                <h3 className="font-bold">Get in Touch</h3>
                {contactMethods.map((method) => {
                  const Icon = method.icon;
                  return (
                    <a
                      key={method.label}
                      href={method.action}
                      target={method.action.startsWith('http') ? '_blank' : undefined}
                      rel={method.action.startsWith('http') ? 'noopener noreferrer' : undefined}
                      className="flex items-center gap-3 p-4 bg-card border border-border rounded-xl hover:border-primary transition-colors"
                    >
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: `${method.color}20` }}
                      >
                        <Icon className="w-6 h-6" style={{ color: method.color }} />
                      </div>
                      <div className="flex-1">
                        <p className="font-medium">{method.label}</p>
                        <p className="text-sm text-muted-foreground">{method.value}</p>
                        <p className="text-xs text-muted-foreground mt-1">{method.subtitle}</p>
                      </div>
                    </a>
                  );
                })}
              </div>

              {/* Contact Form */}
              <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2 mb-2">
                  <MessageSquare className="w-5 h-5 text-primary" />
                  <h3 className="font-bold">Send us a Message</h3>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">Your Name</label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => handleChange('name', e.target.value)}
                      className="w-full px-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="John Doe"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">Email Address</label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => handleChange('email', e.target.value)}
                      className="w-full px-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="you@example.com"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">Subject</label>
                    <input
                      type="text"
                      value={formData.subject}
                      onChange={(e) => handleChange('subject', e.target.value)}
                      className="w-full px-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="How can we help?"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">Message</label>
                    <textarea
                      value={formData.message}
                      onChange={(e) => handleChange('message', e.target.value)}
                      rows={5}
                      className="w-full px-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                      placeholder="Describe your issue or question..."
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSending}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 font-medium"
                  >
                    {isSending ? (
                      'Sending...'
                    ) : (
                      <>
                        <Send className="w-5 h-5" />
                        Send Message
                      </>
                    )}
                  </button>
                </form>
              </div>

              {/* Business Hours */}
              <div className="bg-primary/10 border border-primary/20 rounded-xl p-4">
                <h4 className="font-medium mb-2">Support Hours</h4>
                <p className="text-sm text-muted-foreground">
                  Our team is available 24/7 for urgent issues. Email responses typically within 24
                  hours during business days.
                </p>
              </div>
            </>
          ) : (
            <div className="text-center py-12">
              <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-10 h-10 text-green-500" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Message Sent!</h2>
              <p className="text-muted-foreground mb-6">
                We've received your message and will respond within 24 hours.
              </p>
              <button
                onClick={() => navigate(-1)}
                className="px-6 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors font-medium"
              >
                Back to Help
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
