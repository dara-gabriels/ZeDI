import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  Instagram,
  Twitter,
  Linkedin,
  Plus,
  ExternalLink,
  Check,
  X,
  TrendingUp,
  Briefcase,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  apiListSocialLinks,
  apiSaveSocialLink,
  apiRemoveSocialLink,
  type SocialLinkData,
  type SocialPlatform,
} from '../../../lib/api';

interface LocalLink {
  id: string | null;
  platform: SocialPlatform;
  url: string;
}

const PLATFORMS: { name: string; key: SocialPlatform; icon: any; color: string; baseCredit: number }[] = [
  { name: 'X (Twitter)', key: 'X', icon: Twitter, color: '#1DA1F2', baseCredit: 10 },
  { name: 'Instagram', key: 'INSTAGRAM', icon: Instagram, color: '#E4405F', baseCredit: 10 },
  { name: 'LinkedIn', key: 'LINKEDIN', icon: Linkedin, color: '#0A66C2', baseCredit: 12 },
  { name: 'Upwork', key: 'UPWORK', icon: Briefcase, color: '#6FDA44', baseCredit: 15 },
];

export function SocialLinksScreen() {
  const navigate = useNavigate();
  const [links, setLinks] = useState<LocalLink[]>([]);
  const [editingPlatform, setEditingPlatform] = useState<SocialPlatform | null>(null);
  const [tempUrl, setTempUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiListSocialLinks()
      .then(({ links: data }) =>
        setLinks(
          data.map((l: SocialLinkData) => ({
            id: l.id,
            platform: l.platform,
            url: l.profileUrl ?? '',
          })),
        ),
      )
      .catch(() => {});
  }, []);

  const totalCredit = links.length * 10;

  const handleEditLink = (platform: SocialPlatform) => {
    const existing = links.find((l) => l.platform === platform);
    setEditingPlatform(platform);
    setTempUrl(existing?.url || '');
  };

  const handleSaveLink = async () => {
    if (!editingPlatform) return;
    if (!tempUrl || !tempUrl.startsWith('http')) {
      toast.error('Please enter a valid URL starting with http');
      return;
    }
    setSaving(true);
    try {
      const { link } = await apiSaveSocialLink({ platform: editingPlatform, profileUrl: tempUrl });
      setLinks((prev) => {
        const idx = prev.findIndex((l) => l.platform === editingPlatform);
        const entry = { id: link.id, platform: editingPlatform, url: tempUrl };
        return idx >= 0 ? prev.map((l, i) => (i === idx ? entry : l)) : [...prev, entry];
      });
      toast.success('Social link saved!');
      setEditingPlatform(null);
      setTempUrl('');
    } catch {
      toast.error('Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveLink = async (platform: SocialPlatform) => {
    const link = links.find((l) => l.platform === platform);
    if (!link?.id) return;
    try {
      await apiRemoveSocialLink(link.id);
      setLinks((prev) => prev.filter((l) => l.platform !== platform));
      toast.success('Social link removed');
    } catch {
      toast.error('Failed to remove. Please try again.');
    }
  };

  return (
    <div
      className="min-h-screen bg-background relative"
      style={{
        backgroundImage: 'url(https://images.unsplash.com/photo-1656703860249-6e69ee42ff8a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm pointer-events-none" />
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
          <h1>Social Links</h1>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
        {/* Social Credit Card */}
        <div className="bg-gradient-to-br from-primary to-primary/60 rounded-2xl p-6 text-white">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-5 h-5" />
            <h3 className="font-bold">Social Credit Score</h3>
          </div>
          <div className="flex items-end gap-2">
            <span className="text-4xl font-bold">{totalCredit}</span>
            <span className="text-sm opacity-80 mb-1">points</span>
          </div>
          <p className="text-xs opacity-80 mt-2">
            Link and verify your social media accounts to increase your social credit score
          </p>
        </div>

        {/* Info */}
        <div className="bg-primary/10 border border-primary/20 rounded-xl p-4">
          <p className="text-sm">
            <strong>What is Social Credit?</strong>
            <br />
            Link your social media accounts to build trust and unlock features. Verified accounts
            earn credit points that contribute to your overall reputation on ZeDI.
          </p>
        </div>

        {/* Social Platforms */}
        <div className="space-y-3">
          <h3 className="font-bold">Available Platforms</h3>
          {PLATFORMS.map((platform) => {
            const Icon = platform.icon;
            const linkedData = links.find((l) => l.platform === platform.key);
            const isLinked = !!linkedData;

            return (
              <div
                key={platform.name}
                className="bg-card border border-border rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center"
                      style={{ backgroundColor: `${platform.color}20` }}
                    >
                      <Icon className="w-5 h-5" style={{ color: platform.color }} />
                    </div>
                    <div>
                      <p className="font-medium">{platform.name}</p>
                      <p className="text-xs text-muted-foreground">
                        +{platform.baseCredit} credit points
                      </p>
                    </div>
                  </div>

                  {isLinked && (
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-green-500/10 text-green-500 rounded-lg">
                      <Check className="w-4 h-4" />
                      <span className="text-xs font-medium">Linked</span>
                    </div>
                  )}
                </div>

                {isLinked && linkedData.url && (
                  <div className="flex items-center gap-2 px-3 py-2 bg-secondary rounded-lg">
                    <a
                      href={linkedData.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 text-xs text-muted-foreground hover:text-primary truncate"
                    >
                      {linkedData.url}
                    </a>
                    <ExternalLink className="w-3 h-3 text-muted-foreground" />
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={() => handleEditLink(platform.key)}
                    className="flex-1 py-2 bg-secondary hover:bg-secondary/80 rounded-lg transition-colors text-sm font-medium"
                  >
                    {isLinked ? 'Edit Link' : 'Add Link'}
                  </button>
                  {isLinked && (
                    <button
                      onClick={() => handleRemoveLink(platform.key)}
                      className="px-4 py-2 bg-red-500/10 text-red-500 hover:bg-red-500/20 rounded-lg transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Edit Modal */}
      {editingPlatform && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-card border border-border rounded-2xl p-6 max-w-md w-full">
            <h3 className="font-bold text-lg mb-4">
              {links.find((l) => l.platform === editingPlatform) ? 'Edit' : 'Add'} {editingPlatform}{' '}
              Link
            </h3>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Profile URL</label>
                <input
                  type="url"
                  value={tempUrl}
                  onChange={(e) => setTempUrl(e.target.value)}
                  placeholder={`https://${editingPlatform.toLowerCase()}.com/yourusername`}
                  className="w-full px-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20"
                  autoFocus
                />
                <p className="text-xs text-muted-foreground mt-2">
                  Enter the full URL to your {editingPlatform} profile
                </p>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setEditingPlatform(null);
                    setTempUrl('');
                  }}
                  className="flex-1 py-3 bg-secondary hover:bg-secondary/80 rounded-xl transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveLink}
                  disabled={saving}
                  className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors font-medium disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save'}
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
