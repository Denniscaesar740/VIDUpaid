import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAppStore } from '@/store/app-store';
import {
  LayoutDashboard,
  Sparkles,
  Video,
  History,
  Settings,
  Radio,
  Wand2,
  LogIn,
  CreditCard,
  Shield,
} from 'lucide-react';

interface AppShellProps {
  children: ReactNode;
}

const navItems = [
  { to: '/character-replacement', label: 'Character Replacement', icon: Wand2 },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/avatar-studio', label: 'Avatar Studio', icon: Sparkles },
  { to: '/live-call', label: 'Avatar Call', icon: Video },
  { to: '/history', label: 'History', icon: History },
  { to: '/billing', label: 'Billing & Credits', icon: CreditCard },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const setCustomViduApiKey = useAppStore((s) => s.setCustomViduApiKey);
  const syncFromServer = useAppStore((s) => s.syncFromServer);
  const syncedRef = useRef(false);
  const [account, setAccount] = useState<{
    email: string;
    credits: number;
    role?: 'user' | 'admin';
  } | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('vidu_auth_token');
    if (!token) return;
    if (!syncedRef.current) {
      syncedRef.current = true;
      void syncFromServer();
    }
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (res.status === 401) {
          localStorage.removeItem('vidu_auth_token');
          setCustomViduApiKey('');
          navigate('/login');
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          user?: { email: string; apiKey: string; credits: number; role?: 'user' | 'admin' };
        };
        if (data.user) {
          setAccount({
            email: data.user.email,
            credits: data.user.credits,
            role: data.user.role,
          });
          setCustomViduApiKey(data.user.apiKey);
        }
      })
      .catch(() => undefined);
  }, [location.pathname, navigate, setCustomViduApiKey, syncFromServer]);

  const handleSignOut = () => {
    localStorage.removeItem('vidu_auth_token');
    setCustomViduApiKey('');
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-zinc-800/80 bg-zinc-950/80 backdrop-blur-xl flex flex-col shrink-0">
        <div className="h-16 px-5 flex items-center justify-between border-b border-zinc-800/80">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-blue-500 flex items-center justify-center shadow-lg shadow-violet-500/20">
              <Radio className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold tracking-tight text-sm text-white group-hover:text-violet-300 transition-colors">
              AVATAR LIVE AI
            </span>
          </Link>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-300 border border-violet-500/20">
            vidu-s3
          </span>
        </div>

        <nav className="p-3 flex md:flex-col gap-1 overflow-x-auto flex-1">
          {navItems.map((item) => {
            const active = location.pathname === item.to;
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-violet-600/20 to-blue-600/15 text-white border border-violet-500/30 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/70 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
          {account?.role === 'admin' && (
            <Link
              to="/admin"
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${
                location.pathname === '/admin'
                  ? 'bg-gradient-to-r from-violet-600/20 to-blue-600/15 text-white border border-violet-500/30 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/70 border border-transparent'
              }`}
            >
              <Shield className="w-4 h-4 shrink-0" />
              Admin
            </Link>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="md:mt-auto flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-transparent transition-all whitespace-nowrap cursor-pointer"
          >
            <LogIn className="w-4 h-4 shrink-0 rotate-180" />
            Sign Out
          </button>
        </nav>

        <div className="hidden md:block mt-auto p-4 border-t border-zinc-800/80">
          <div className="rounded-xl bg-zinc-900/70 border border-zinc-800 p-3.5 space-y-1">
            {account ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-zinc-200 truncate">{account.email}</p>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30 shrink-0">
                    {account.credits} Credits
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  Personal API key active.
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-medium text-zinc-300">Vidu S3 Real-Time</p>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  WebSocket control + AliRTC media pipeline.
                </p>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 flex flex-col">
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
