import { useNavigate } from 'react-router';
import { ArrowLeft, Zap, Shield, Users, TrendingUp, Heart, ExternalLink } from 'lucide-react';

export function AboutScreen() {
  const navigate = useNavigate();

  const features = [
    {
      icon: Zap,
      title: 'Smart Budgeting',
      description: 'Allocate money to expenses and track spending with AI-powered insights',
      color: '#F59E0B',
    },
    {
      icon: Shield,
      title: 'Bank-Level Security',
      description: 'Your data is protected with encryption, biometric auth, and 2FA',
      color: '#10B981',
    },
    {
      icon: Users,
      title: 'Tree Network',
      description: 'Connect with family and friends, manage spending permissions',
      color: '#8523EC',
    },
    {
      icon: TrendingUp,
      title: 'Financial Growth',
      description: 'Track your progress, set goals, and build wealth intentionally',
      color: '#4783EF',
    },
  ];

  const team = [
    { role: 'Founder & CEO', count: '2010' },
    { role: 'Active Users', count: '100K+' },
    { role: 'Transactions', count: '₦50B+' },
    { role: 'Countries', count: '15' },
  ];

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1635776063328-153b13e3c245?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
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
            <h1>About ZeDI</h1>
          </div>
        </div>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
          {/* Logo */}
          <div className="text-center py-6">
            <img
              src="/logo.png"
              alt="ZeDI Logo"
              className="w-48 h-48 mx-auto rounded-3xl object-contain"
            />
          </div>

          {/* Mission */}
          <div className="bg-card border border-border rounded-2xl p-6">
            <div className="flex items-center gap-2 mb-3">
              <Heart className="w-5 h-5 text-primary" />
              <h3 className="font-bold">Our Mission</h3>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              ZeDI empowers you to take control of your finances with smart budgeting tools,
              AI-powered insights, and a supportive community. We believe everyone deserves
              financial freedom and the ability to spend with intention.
            </p>
          </div>

          {/* Features */}
          <div className="space-y-3">
            <h3 className="font-bold">What We Offer</h3>
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="bg-card border border-border rounded-xl p-4"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${feature.color}20` }}
                    >
                      <Icon className="w-5 h-5" style={{ color: feature.color }} />
                    </div>
                    <div>
                      <h4 className="font-medium mb-1">{feature.title}</h4>
                      <p className="text-sm text-muted-foreground">{feature.description}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Stats */}
          <div className="bg-gradient-to-br from-primary/20 to-[#8523EC]/20 border border-primary/30 rounded-2xl p-6">
            <h3 className="font-bold mb-4 text-center">Our Impact</h3>
            <div className="grid grid-cols-2 gap-4">
              {team.map((stat) => (
                <div key={stat.role} className="text-center">
                  <div className="text-2xl font-bold text-primary mb-1">{stat.count}</div>
                  <div className="text-xs text-muted-foreground">{stat.role}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Version & Legal */}
          <div className="space-y-2">
            <button
              onClick={() => window.open('https://zedi.com/terms', '_blank')}
              className="w-full flex items-center justify-between p-4 bg-card border border-border rounded-xl hover:border-primary transition-colors"
            >
              <span className="font-medium">Terms of Service</span>
              <ExternalLink className="w-5 h-5 text-muted-foreground" />
            </button>

            <button
              onClick={() => window.open('https://zedi.com/privacy', '_blank')}
              className="w-full flex items-center justify-between p-4 bg-card border border-border rounded-xl hover:border-primary transition-colors"
            >
              <span className="font-medium">Privacy Policy</span>
              <ExternalLink className="w-5 h-5 text-muted-foreground" />
            </button>

            <button
              onClick={() => window.open('https://zedi.com/licenses', '_blank')}
              className="w-full flex items-center justify-between p-4 bg-card border border-border rounded-xl hover:border-primary transition-colors"
            >
              <span className="font-medium">Open Source Licenses</span>
              <ExternalLink className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          {/* Footer */}
          <div className="text-center pt-6 pb-4 space-y-2">
            <p className="text-sm text-muted-foreground">ZeDI Wallet v1.0.0</p>
            <p className="text-xs text-muted-foreground">
              © 2026 ZeDI Technologies. All rights reserved.
            </p>
            <p className="text-xs text-muted-foreground">
              Licensed by the Central Bank of Nigeria
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
