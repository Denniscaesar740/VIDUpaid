import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Avatar, CreateAvatarInput } from '@/types/avatar';
import type { LiveSessionRecord } from '@/types/session';

function authHeaders(): Record<string, string> | null {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('vidu_auth_token') : null;
  if (!token) return null;
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

interface AppState {
  avatars: Avatar[];
  sessions: LiveSessionRecord[];
  selectedAvatarId: string | null;
  customViduApiKey: string;

  syncFromServer: () => Promise<void>;
  addAvatar: (input: CreateAvatarInput) => Avatar;
  updateAvatar: (id: string, updates: Partial<CreateAvatarInput>) => void;
  deleteAvatar: (id: string) => void;
  setSelectedAvatarId: (id: string | null) => void;
  setCustomViduApiKey: (key: string) => void;

  addSession: (session: LiveSessionRecord) => void;
  updateSession: (id: string, updates: Partial<LiveSessionRecord>) => void;
  clearSessions: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      avatars: [],
      sessions: [],
      selectedAvatarId: null,
      customViduApiKey: '',

      setCustomViduApiKey: (key) => set({ customViduApiKey: key.trim() }),

      syncFromServer: async () => {
        const headers = authHeaders();
        if (!headers) return;
        try {
          const [avRes, sessRes] = await Promise.all([
            fetch('/api/data/avatars', { headers }),
            fetch('/api/data/sessions', { headers }),
          ]);
          if (avRes.ok) {
            const avData = (await avRes.json()) as {
              avatars?: Array<{
                id: string;
                name: string;
                imageUrl: string;
                persona: string;
                voice: string;
                createdAt: string;
              }>;
            };
            if (Array.isArray(avData.avatars)) {
              set({
                avatars: avData.avatars.map((a) => ({
                  id: a.id,
                  name: a.name,
                  description: '',
                  referenceImageUrl: a.imageUrl,
                  consentConfirmed: true,
                  configuration: {
                    persona: a.persona,
                    voice: a.voice,
                    callMode: 'video',
                    enableRecording: false,
                  },
                  createdAt: a.createdAt,
                  updatedAt: a.createdAt,
                })),
              });
            }
          }
          if (sessRes.ok) {
            const sessData = (await sessRes.json()) as { sessions?: LiveSessionRecord[] };
            if (Array.isArray(sessData.sessions)) {
              set({ sessions: sessData.sessions });
            }
          }
        } catch {
          // Keep cached local data if offline/unavailable
        }
      },

      addAvatar: (input) => {
        const now = new Date().toISOString();
        const avatar: Avatar = {
          id: `av_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          ...input,
          createdAt: now,
          updatedAt: now,
        };
        set((state) => ({
          avatars: [avatar, ...state.avatars],
          selectedAvatarId: avatar.id,
        }));
        const headers = authHeaders();
        if (headers) {
          void fetch('/api/data/avatars', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              id: avatar.id,
              name: avatar.name,
              imageUrl: avatar.referenceImageUrl,
              persona: avatar.configuration.persona,
              voice: avatar.configuration.voice,
            }),
          }).catch(() => undefined);
        }
        return avatar;
      },

      updateAvatar: (id, updates) => {
        set((state) => ({
          avatars: state.avatars.map((av) =>
            av.id === id
              ? { ...av, ...updates, updatedAt: new Date().toISOString() }
              : av
          ),
        }));
      },

      deleteAvatar: (id) => {
        set((state) => ({
          avatars: state.avatars.filter((av) => av.id !== id),
          selectedAvatarId: state.selectedAvatarId === id ? null : state.selectedAvatarId,
        }));
        const headers = authHeaders();
        if (headers) {
          void fetch(`/api/data/avatars/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers,
          }).catch(() => undefined);
        }
      },

      setSelectedAvatarId: (id) => set({ selectedAvatarId: id }),

      addSession: (session) => {
        set((state) => ({
          sessions: [session, ...state.sessions],
        }));
        const headers = authHeaders();
        if (headers) {
          void fetch('/api/data/sessions', {
            method: 'POST',
            headers,
            body: JSON.stringify(session),
          }).catch(() => undefined);
        }
      },

      updateSession: (id, updates) => {
        set((state) => ({
          sessions: state.sessions.map((s) => (s.id === id ? { ...s, ...updates } : s)),
        }));
      },

      clearSessions: () => {
        set({ sessions: [] });
        const headers = authHeaders();
        if (headers) {
          void fetch('/api/data/sessions', {
            method: 'DELETE',
            headers,
          }).catch(() => undefined);
        }
      },
    }),
    {
      name: 'avatar-live-ai-storage',
    }
  )
);
