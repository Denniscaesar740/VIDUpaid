import { useEffect, useState } from 'react';
import { Minus, Plus, RefreshCw, Shield, Users, Video, Zap } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';

interface AdminStats {
  totalUsers: number;
  totalSessions: number;
  totalCreditsRemaining: number;
  totalCreditsPurchased: number;
}

interface AdminUser {
  id: string;
  fullName?: string;
  email: string;
  apiKey: string;
  credits: number;
  role: 'user' | 'admin';
  createdAt: string;
}

export function AdminPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = async () => {
    const token = localStorage.getItem('vidu_auth_token');
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [statsRes, usersRes] = await Promise.all([
        fetch('/api/admin/stats', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/users', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (!statsRes.ok || !usersRes.ok) {
        const msg = statsRes.status === 403 ? 'Admin access required.' : 'Failed to load admin data.';
        throw new Error(msg);
      }
      const statsData = (await statsRes.json()) as AdminStats;
      const usersData = (await usersRes.json()) as { users: AdminUser[] };
      setStats(statsData);
      setUsers(usersData.users || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const adjustCredits = async (userId: string, amount: number) => {
    const token = localStorage.getItem('vidu_auth_token');
    if (!token) return;
    setBusyId(userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/credits`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount }),
      });
      if (!res.ok) throw new Error('Failed to adjust credits');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to adjust credits');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
              <Shield className="w-6 h-6 text-violet-400" />
              Admin Dashboard
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Manage users, monitor credit balances, and inspect platform usage.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/10 bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-200 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {stats && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Users</span>
                <Users className="w-4 h-4 text-violet-400" />
              </div>
              <p className="text-3xl font-bold text-white mt-2">{stats.totalUsers}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Sessions</span>
                <Video className="w-4 h-4 text-blue-400" />
              </div>
              <p className="text-3xl font-bold text-white mt-2">{stats.totalSessions}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Credits Sold</span>
                <Zap className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-3xl font-bold text-white mt-2">{stats.totalCreditsPurchased}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Credits Outstanding</span>
                <Zap className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-3xl font-bold text-white mt-2">{stats.totalCreditsRemaining}</p>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-white/10 bg-zinc-900/60 overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10">
            <h2 className="text-sm font-semibold text-white">Registered Accounts</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-black/30 text-zinc-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">API Key</th>
                  <th className="px-5 py-3">Credits</th>
                  <th className="px-5 py-3 text-right">Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5">
                      <p className="text-zinc-100 font-medium">{u.fullName || '—'}</p>
                      <p className="text-zinc-500">{u.email}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          u.role === 'admin'
                            ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-emerald-300/90 max-w-[180px] truncate">
                      {u.apiKey}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-white">{u.credits}</td>
                    <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() => void adjustCredits(u.id, 10)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3 h-3" /> 10
                      </button>
                      <button
                        type="button"
                        disabled={busyId === u.id || u.credits <= 0}
                        onClick={() => void adjustCredits(u.id, -5)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 cursor-pointer disabled:opacity-50"
                      >
                        <Minus className="w-3 h-3" /> 5
                      </button>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && !loading && (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-zinc-500">
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
