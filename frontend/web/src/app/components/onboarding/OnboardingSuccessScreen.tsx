import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { motion } from "motion/react";
import {
  CheckCircle,
  Wallet,
  PieChart,
  ShieldCheck,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { useOnboarding } from "../../context/OnboardingContext";
import { useAuth } from "../../context/AuthContext";
import { toast } from "sonner";

const FEATURES = [
  {
    icon: Wallet,
    title: "Smart Wallet",
    desc: "Allocate money across expenses before you spend",
    color: "#4783EF",
  },
  {
    icon: PieChart,
    title: "Expense Control",
    desc: "Every spend tracked against its budget envelope",
    color: "#8523EC",
  },
  {
    icon: ShieldCheck,
    title: "PIN-Protected",
    desc: "Your 4-digit PIN guards every transaction",
    color: "#093BE7",
  },
];

// Lightweight confetti burst using canvas
function ConfettiBurst() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const COLORS = [
      "#4783EF",
      "#8523EC",
      "#093BE7",
      "#C3B7E2",
      "#4FFFB0",
      "#FFD700",
    ];
    const particles: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      color: string;
      size: number;
      alpha: number;
      rotation: number;
      rotSpeed: number;
    }[] = [];

    const CX = canvas.width / 2;
    const CY = canvas.height * 0.35;

    for (let i = 0; i < 120; i++) {
      const angle = (Math.PI * 2 * i) / 120 + Math.random() * 0.3;
      const speed = 4 + Math.random() * 8;
      particles.push({
        x: CX,
        y: CY,
        vx: Math.cos(angle) * speed * 1.4,
        vy: Math.sin(angle) * speed - 4,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        size: 4 + Math.random() * 6,
        alpha: 1,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.2,
      });
    }

    let raf: number;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.25;
        p.vx *= 0.98;
        p.alpha -= 0.012;
        p.rotation += p.rotSpeed;
        if (p.alpha <= 0) continue;
        alive = true;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
      if (alive) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-50"
    />
  );
}

export function OnboardingSuccessScreen() {
  const navigate = useNavigate();
  const { data, completeOnboarding } = useOnboarding();
  const { signUp } = useAuth();
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);

  const firstName = data.firstName || "there";

  const handleEnter = async () => {
    if (accountCreated) {
      completeOnboarding();
      navigate("/");
      return;
    }

    setIsCreatingAccount(true);

    const success = await signUp(
      data.email,
      data.password,
      `${data.firstName} ${data.lastName}`,
      data.phoneNumber,
    );

    setIsCreatingAccount(false);

    if (success) {
      setAccountCreated(true);
      completeOnboarding();
      navigate("/");
    } else {
      toast.error("Account creation failed. This email may already be in use.");
    }
  };

  return (
    <div
      className="min-h-screen bg-[#0A0E1A] text-white flex flex-col overflow-hidden relative"
      style={{
        backgroundImage:
          "url(https://images.unsplash.com/photo-1635776063043-ab23b4c226f6?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080)",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#0A0E1A]/70 via-[#4783EF]/25 to-[#8523EC]/30"></div>
      <div className="relative z-10 min-h-screen flex flex-col">
        <ConfettiBurst />

        <div className="max-w-lg mx-auto px-6 py-10 flex flex-col flex-1 relative z-10">
          {/* Hero */}
          <motion.div
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, type: "spring", bounce: 0.4 }}
            className="flex flex-col items-center text-center mb-10 mt-4"
          >
            {/* Logo badge */}
            <div className="relative mb-6">
              <motion.div
                animate={{ rotate: [0, 5, -5, 0] }}
                transition={{ duration: 2, repeat: Infinity, repeatDelay: 3 }}
                className="w-28 h-28 bg-gradient-to-br from-[#4783EF] via-[#8523EC] to-[#C3B7E2] rounded-3xl flex items-center justify-center shadow-2xl shadow-[#4783EF]/40"
              >
                <span className="text-5xl font-bold text-white">Z</span>
              </motion.div>
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.5, duration: 0.4, type: "spring" }}
                className="absolute -bottom-2 -right-2 w-9 h-9 bg-green-500 rounded-full flex items-center justify-center border-2 border-[#0A0E1A]"
              >
                <CheckCircle className="w-5 h-5 text-white fill-white" />
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              <div className="flex items-center justify-center gap-2 mb-3">
                <Sparkles className="w-5 h-5 text-yellow-400" />
                <span className="text-yellow-400 text-sm font-medium tracking-wide uppercase">
                  Account Created
                </span>
                <Sparkles className="w-5 h-5 text-yellow-400" />
              </div>

              <h1 className="text-3xl font-bold mb-3">
                Welcome to ZeDI,{" "}
                <span className="bg-gradient-to-r from-[#4783EF] to-[#8523EC] bg-clip-text text-transparent">
                  {firstName}!
                </span>
              </h1>
              <p className="text-gray-400 text-base mb-2">
                Your username:{" "}
                <span className="text-white font-mono">{data.username}</span>
              </p>
              <p className="text-gray-400 text-base">
                Level 1 verification complete. Access core features now, upgrade
                for more.
              </p>
            </motion.div>
          </motion.div>

          {/* Feature highlights */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.5 }}
            className="space-y-3 mb-10"
          >
            {FEATURES.map((feat, idx) => (
              <motion.div
                key={feat.title}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.6 + idx * 0.1, duration: 0.4 }}
                className="flex items-center gap-4 bg-[#1A1F2E] border border-gray-700/50 rounded-2xl p-4"
              >
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{
                    backgroundColor: `${feat.color}20`,
                    border: `1px solid ${feat.color}40`,
                  }}
                >
                  <feat.icon
                    className="w-5 h-5"
                    style={{ color: feat.color }}
                  />
                </div>
                <div>
                  <p className="font-semibold text-sm">{feat.title}</p>
                  <p className="text-gray-400 text-xs">{feat.desc}</p>
                </div>
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.8 + idx * 0.1 }}
                  className="ml-auto w-6 h-6 rounded-full bg-green-500/20 border border-green-500/40 flex items-center justify-center flex-shrink-0"
                >
                  <CheckCircle className="w-3.5 h-3.5 text-green-400" />
                </motion.div>
              </motion.div>
            ))}
          </motion.div>

          {/* CTA */}
          <motion.button
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.9, duration: 0.4 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleEnter}
            disabled={isCreatingAccount}
            className="w-full py-4 mt-auto bg-gradient-to-r from-[#4783EF] to-[#8523EC] text-white rounded-2xl font-semibold text-lg flex items-center justify-center gap-3 shadow-lg shadow-[#4783EF]/30 hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {isCreatingAccount ? "Creating your account..." : "Enter ZeDI"}
            {!isCreatingAccount && <ArrowRight className="w-5 h-5" />}
          </motion.button>

          <p className="text-center text-xs text-gray-500 mt-4">
            Your wallet is ready. Allocate, track, and spend with intention.
          </p>
        </div>
      </div>
    </div>
  );
}
