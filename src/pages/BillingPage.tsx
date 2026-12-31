import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppStore } from '@/store/app-store';

interface CreditPackage {
  id: string;
  name: string;
  credits: number;
  price: string;
  description: string;
  popular?: boolean;
  features: string[];
}

const CREDIT_PACKAGES: CreditPackage[] = [
  {
    id: 'starter',
    name: 'Starter Pack',
    credits: 25,
    price: '$9',
    description: 'Ideal for testing live character replacement and short streams.',
    features: [
      '25 live Vidu S3 sessions',
      'Personal vidu_usr_ API key',
      'OBS Studio real-time output',
    ],
  },
  {
    id: 'creator',
    name: 'Creator Pack',
    credits: 100,
    price: '$29',
    popular: true,
    description: 'Best value for regular streamers and content creators.',
    features: [
      '100 live Vidu S3 sessions',
      'Priority WebRTC & WS relay',
      'Custom avatar & voice presets',
    ],
  },
  {
    id: 'pro',
    name: 'Pro Studio',
    credits: 500,
    price: '$99',
    description: 'High-volume capacity for agencies and daily broadcasters.',
    features: [
      '500 live Vidu S3 sessions',
      'Dedicated key rotation',
      'Full HD OBS broadcast relay',
    ],
  },
];

export function BillingPage() {
  const setCustomViduApiKey = useAppStore((s) => s.setCustomViduApiKey);
  const [account, setAccount] = useState<{
    email: string;
    apiKey: string;
    credits: number;
  } | null>(null);
  const [loadingPkg, setLoadingPkg] = useState<string | null>(null);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<
    Array<{
      id: string;
      type: 'starter' | 'purchase' | 'usage';
      amount: number;
      balanceAfter: number;
      description: string;
      createdAt: string;
    }>
  >([]);

  const loadTransactions = async () => {
    const token = localStorage.getItem('vidu_auth_token');
    if (!token) return;
    try {
      const res = await fetch('/api/data/transactions', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { transactions?: typeof transactions };
      if (Array.isArray(data.transactions)) {
        setTransactions(data.transactions);
      }
    } catch {
      // Ignore network errors
    }
  };

  const loadAccount = async () => {
    const token = localStorage.getItem('vidu_auth_token');
    if (!token) return;
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        user?: { email: string; apiKey: string; credits: number };
      };
      if (data.user) {
        setAccount(data.user);
        setCustomViduApiKey(data.user.apiKey);
      }
    } catch {
      // Ignore network errors
    }
  };

  useEffect(() => {
    void loadAccount();
    void loadTransactions();
  }, []);

  const handlePurchase = async (pkg: CreditPackage) => {
    const token = localStorage.getItem('vidu_auth_token');
    if (!token) return;
    setLoadingPkg(pkg.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/auth/credits/add', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount: pkg.credits }),
      });
      const data = (await res.json()) as {
        user?: { email: string; apiKey: string; credits: number };
        error?: string;
      };
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Failed to add credits');
      }
      setAccount(data.user);
      setNotice(`Added ${pkg.credits} credits (${pkg.name}) to your account.`);
      void loadTransactions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purchase failed');
    } finally {
      setLoadingPkg(null);
    }
  };

  const handleRegenerateKey = async () => {
    const token = localStorage.getItem('vidu_auth_token');
    if (!token) return;
    setRotatingKey(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/auth/regenerate-key', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        user?: { email: string; apiKey: string; credits: number };
        error?: string;
      };
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Failed to rotate API key');
      }
      setAccount(data.user);
      setCustomViduApiKey(data.user.apiKey);
      setNotice('Personal API key rotated and updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rotate API key');
    } finally {
      setRotatingKey(false);
    }
  };

  const handleCopyKey = () => {
    if (!account?.apiKey) return;
    void navigator.clipboard.writeText(account.apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AppShell>
      <div className="space-y-8 max-w-5xl">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Billing &amp; Credits
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Purchase streaming credits and manage your personal server-issued API key.
          </p>
        </div>

        {notice && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Current Balance & API Key */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-500/10 to-zinc-900/80 p-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">Available Balance</span>
              <Zap className="w-4 h-4 text-violet-400" />
            </div>
            <div className="text-3xl font-bold text-white">
              {account ? account.credits : '—'}{' '}
              <span className="text-sm font-normal text-zinc-400">Credits</span>
            </div>
            <p className="text-xs text-zinc-400">
              2 credits are deducted per second of live streaming.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">Personal API Key</span>
              <KeyRound className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-black/40 border border-white/10 px-3 py-2">
              <code className="text-xs text-emerald-300 font-mono truncate flex-1">
                {account?.apiKey || 'Loading...'}
              </code>
              <button
                type="button"
                onClick={handleCopyKey}
                className="text-zinc-400 hover:text-white cursor-pointer"
                title="Copy API Key"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-zinc-500">
                Linked to platform Vidu S3 engine
              </span>
              <button
                type="button"
                onClick={() => void handleRegenerateKey()}
                disabled={rotatingKey}
                className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rotatingKey ? 'animate-spin' : ''}`} />
                Rotate Key
              </button>
            </div>
          </div>
        </div>

        {/* Credit Packages */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-white">Purchase Credits</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {CREDIT_PACKAGES.map((pkg) => (
              <div
                key={pkg.id}
                className={`rounded-2xl border p-6 flex flex-col justify-between space-y-6 ${
                  pkg.popular
                    ? 'border-violet-500/50 bg-violet-500/[0.06] shadow-lg shadow-violet-500/10'
                    : 'border-white/10 bg-zinc-900/60'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">{pkg.name}</span>
                    {pkg.popular && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/20 text-violet-300 border border-violet-500/30">
                        <Sparkles className="w-3 h-3" />
                        Popular
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-3xl font-bold text-white">{pkg.price}</span>
                    <span className="text-xs text-zinc-400 ml-1.5">/ {pkg.credits} credits</span>
                  </div>
                  <p className="text-xs text-zinc-400">{pkg.description}</p>
                  <ul className="space-y-2 pt-2">
                    {pkg.features.map((feat) => (
                      <li key={feat} className="flex items-center gap-2 text-xs text-zinc-300">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        {feat}
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => void handlePurchase(pkg)}
                  disabled={loadingPkg === pkg.id}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                    pkg.popular
                      ? 'bg-violet-600 hover:bg-violet-500 text-white'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  {loadingPkg === pkg.id ? 'Processing...' : `Buy ${pkg.credits} Credits`}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Credit Transaction History */}
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-white">Credit History</h2>
          <div className="rounded-2xl border border-white/10 bg-zinc-900/60 overflow-hidden">
            {transactions.length === 0 ? (
              <p className="p-6 text-xs text-zinc-500">
                No credit transactions yet. History is saved automatically to MongoDB.
              </p>
            ) : (
              <div className="divide-y divide-white/5">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-xs"
                  >
                    <div>
                      <p className="text-zinc-200 font-medium">{tx.description}</p>
                      <p className="text-zinc-500 mt-0.5">
                        {new Date(tx.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`font-semibold ${
                          tx.amount >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} credits
                      </span>
                      <p className="text-zinc-500 mt-0.5">Balance: {tx.balanceAfter}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
