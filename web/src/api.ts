export type SessionListItem = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export type Player = {
  id: string;
  sessionId: string;
  name: string;
  position: number;
  createdAt: string;
};

export type RoundScore = {
  playerId: string;
  rawCards: number;
  multiplier: 1 | 2 | 3 | 4;
  effectiveCards: number;
  tag: null | 'x2' | 'x3' | 'x4';
};

export type Round = {
  id: string;
  createdAt: string;
  updatedAt: string;
  useMultiplier: boolean;
  scores: RoundScore[];
};

export type SessionDetail = {
  session: {
    id: string;
    name: string;
    unitAmount: number;
    doubleThreshold: number;
    tripleThreshold: number;
    quadThreshold: number;
    createdAt: string;
    updatedAt: string;
  };
  players: Player[];
  totals: {
    playerId: string;
    effectiveTotalCards: number;
    normalizedCards: number;
    balanceCents: number;
    balanceYuan: string;
  }[];
  transfers: { fromPlayerId: string; toPlayerId: string; amountCents: number; amountYuan: string }[];
  latestRound: Round | null;
  roundsCount: number;
  rounds: Round[];
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`API_ERROR ${res.status} ${text}`);
  }
  return (await res.json()) as T;
}

export const Api = {
  health: () => api<{ ok: boolean }>('/api/health'),
  listSessions: () => api<{ sessions: SessionListItem[] }>('/api/sessions'),
  createSession: (payload: {
    name?: string;
    players: string[];
    unitAmount?: number;
    doubleThreshold?: number;
    tripleThreshold?: number;
    quadThreshold?: number;
  }) => api<{ session: { id: string } }>('/api/sessions', { method: 'POST', body: JSON.stringify(payload) }),
  getSession: (sessionId: string) => api<SessionDetail>(`/api/sessions/${sessionId}`),
  patchSession: (sessionId: string, payload: Partial<SessionDetail['session']>) =>
    api<{ session: unknown }>(`/api/sessions/${sessionId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  createRound: (sessionId: string, scores: { playerId: string; rawCards: number | '' }[], useMultiplier?: boolean) =>
    api<{ round: unknown }>(`/api/sessions/${sessionId}/rounds`, {
      method: 'POST',
      body: JSON.stringify({ scores, useMultiplier }),
    }),
  patchRound: (roundId: string, scores: { playerId: string; rawCards: number | '' }[], useMultiplier?: boolean) =>
    api<{ ok: true }>(`/api/rounds/${roundId}`, { method: 'PATCH', body: JSON.stringify({ scores, useMultiplier }) }),
  deleteRound: (roundId: string) => api<{ ok: true }>(`/api/rounds/${roundId}`, { method: 'DELETE' }),
  getRound: (roundId: string) =>
    api<{ round: { id: string; sessionId: string; useMultiplier: boolean }; players: Player[]; scores: RoundScore[] }>(`/api/rounds/${roundId}`),
};

