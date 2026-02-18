import { Router } from 'express';
import { z } from 'zod';
import { prisma } from './prisma.js';
import { centsToYuan, computeBalances, getEffectiveScore } from './score.js';
import { computeTransfersGreedy } from './settlement.js';

const createSessionSchema = z.object({
  name: z.string().trim().min(1).max(64).optional(),
  players: z.array(z.string().trim().min(1).max(32)).length(4),
  unitAmount: z.number().positive().max(999999).optional(),
  doubleThreshold: z.number().int().positive().max(9999).optional(),
  tripleThreshold: z.number().int().positive().max(9999).optional(),
  quadThreshold: z.number().int().positive().max(9999).optional(),
});

const patchSessionSchema = z.object({
  name: z.string().trim().min(1).max(64).optional(),
  unitAmount: z.number().positive().max(999999).optional(),
  doubleThreshold: z.number().int().positive().max(9999).optional(),
  tripleThreshold: z.number().int().positive().max(9999).optional(),
  quadThreshold: z.number().int().positive().max(9999).optional(),
});

const upsertRoundSchema = z.object({
  scores: z
    .array(
      z.object({
        playerId: z.string().min(1),
        rawCards: z.union([z.number(), z.string(), z.null(), z.undefined()]).optional(),
      }),
    )
    .min(1),
  useMultiplier: z.boolean().optional(),
});

function defaultSessionName(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseRawCards(v: unknown): number {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0;
  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
  }
  return 0;
}

async function getSessionOrThrow(sessionId: string) {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: {
      players: { orderBy: { position: 'asc' } },
    },
  });
  if (!session) {
    const err = new Error('SESSION_NOT_FOUND');
    // @ts-expect-error attach status
    err.status = 404;
    throw err;
  }
  return session;
}

async function getSessionWithRounds(sessionId: string) {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: {
      players: { orderBy: { position: 'asc' } },
      rounds: {
        orderBy: { createdAt: 'desc' },
        include: {
          scores: true,
        },
      },
    },
  });
  if (!session) {
    const err = new Error('SESSION_NOT_FOUND');
    // @ts-expect-error attach status
    err.status = 404;
    throw err;
  }
  return session;
}

export function createRoutes() {
  const router = Router();

  router.get('/health', async (_req, res) => {
    res.json({ ok: true });
  });

  router.get('/sessions', async (_req, res) => {
    const sessions = await prisma.session.findMany({
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, createdAt: true, updatedAt: true },
    });
    res.json({ sessions });
  });

  router.post('/sessions', async (req, res) => {
    const body = createSessionSchema.parse(req.body);
    const name = body.name?.trim() || defaultSessionName();

    const unitAmount = body.unitAmount ?? 1;
    const doubleThreshold = body.doubleThreshold ?? 8;
    const tripleThreshold = body.tripleThreshold ?? 10;
    const quadThreshold = body.quadThreshold ?? 13;

    const session = await prisma.session.create({
      data: {
        name,
        unitAmount,
        doubleThreshold,
        tripleThreshold,
        quadThreshold,
        players: {
          create: body.players.map((p, idx) => ({
            name: p,
            position: idx + 1,
          })),
        },
      },
      include: { players: { orderBy: { position: 'asc' } } },
    });

    res.json({ session });
  });

  router.get('/sessions/:sessionId', async (req, res) => {
    const { sessionId } = req.params;
    const session = await getSessionWithRounds(sessionId);

    const cfg = {
      doubleThreshold: session.doubleThreshold,
      tripleThreshold: session.tripleThreshold,
      quadThreshold: session.quadThreshold,
    };

    const effectiveTotalsByPlayerId: Record<string, number> = {};
    for (const p of session.players) effectiveTotalsByPlayerId[p.id] = 0;

    const rounds = session.rounds.map((r) => {
      const scores = session.players.map((p) => {
        const s = r.scores.find((x) => x.playerId === p.id);
        const rawCards = s?.rawCards ?? 0;
        const eff = getEffectiveScore(rawCards, cfg, r.useMultiplier);
        effectiveTotalsByPlayerId[p.id] = (effectiveTotalsByPlayerId[p.id] ?? 0) + eff.effectiveCards;
        return { playerId: p.id, ...eff };
      });
      return { id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt, useMultiplier: r.useMultiplier, scores };
    });

    const settlementPlayers = computeBalances({
      unitAmount: session.unitAmount.toString(),
      players: session.players,
      effectiveTotalsByPlayerId,
    });

    const transfers = computeTransfersGreedy(settlementPlayers);

    const totals = settlementPlayers.map((sp) => ({
      playerId: sp.playerId,
      effectiveTotalCards: sp.effectiveTotalCards,
      normalizedCards: sp.normalizedCards,
      balanceCents: sp.balanceCents,
      balanceYuan: centsToYuan(sp.balanceCents),
    }));

    res.json({
      session: {
        id: session.id,
        name: session.name,
        unitAmount: Number(session.unitAmount),
        doubleThreshold: session.doubleThreshold,
        tripleThreshold: session.tripleThreshold,
        quadThreshold: session.quadThreshold,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
      },
      players: session.players,
      totals,
      transfers: transfers.map((t) => ({ ...t, amountYuan: centsToYuan(t.amountCents) })),
      latestRound: rounds[0] ?? null,
      roundsCount: rounds.length,
      rounds,
    });
  });

  router.patch('/sessions/:sessionId', async (req, res) => {
    const { sessionId } = req.params;
    await getSessionOrThrow(sessionId);
    const body = patchSessionSchema.parse(req.body);

    const session = await prisma.session.update({
      where: { id: sessionId },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.unitAmount !== undefined ? { unitAmount: body.unitAmount } : {}),
        ...(body.doubleThreshold !== undefined ? { doubleThreshold: body.doubleThreshold } : {}),
        ...(body.tripleThreshold !== undefined ? { tripleThreshold: body.tripleThreshold } : {}),
        ...(body.quadThreshold !== undefined ? { quadThreshold: body.quadThreshold } : {}),
      },
    });

    res.json({ session });
  });

  router.get('/sessions/:sessionId/rounds', async (req, res) => {
    const { sessionId } = req.params;
    const session = await getSessionOrThrow(sessionId);

    const cfg = {
      doubleThreshold: session.doubleThreshold,
      tripleThreshold: session.tripleThreshold,
      quadThreshold: session.quadThreshold,
    };

    const rounds = await prisma.round.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'desc' },
      include: { scores: true },
    });

    const payload = rounds.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      useMultiplier: r.useMultiplier,
      scores: session.players.map((p) => {
        const s = r.scores.find((x) => x.playerId === p.id);
        const rawCards = s?.rawCards ?? 0;
        const eff = getEffectiveScore(rawCards, cfg, r.useMultiplier);
        return { playerId: p.id, ...eff };
      }),
    }));

    res.json({ rounds: payload });
  });

  router.post('/sessions/:sessionId/rounds', async (req, res) => {
    const { sessionId } = req.params;
    const session = await getSessionOrThrow(sessionId);
    const body = upsertRoundSchema.parse(req.body);

    const byPlayerId: Record<string, number> = {};
    for (const item of body.scores) {
      byPlayerId[item.playerId] = parseRawCards(item.rawCards);
    }

    const players = session.players;
    if (players.length !== 4) {
      return res.status(400).json({ error: 'SESSION_PLAYERS_NOT_4' });
    }

    const round = await prisma.round.create({
      data: {
        sessionId,
        useMultiplier: body.useMultiplier ?? true,
        scores: {
          create: players.map((p) => ({
            playerId: p.id,
            rawCards: byPlayerId[p.id] ?? 0,
          })),
        },
      },
      include: { scores: true },
    });

    res.json({ round });
  });

  router.get('/rounds/:roundId', async (req, res) => {
    const { roundId } = req.params;
    const round = await prisma.round.findUnique({
      where: { id: roundId },
      include: {
        session: { include: { players: { orderBy: { position: 'asc' } } } },
        scores: true,
      },
    });
    if (!round) return res.status(404).json({ error: 'ROUND_NOT_FOUND' });

    const cfg = {
      doubleThreshold: round.session.doubleThreshold,
      tripleThreshold: round.session.tripleThreshold,
      quadThreshold: round.session.quadThreshold,
    };

    const scores = round.session.players.map((p) => {
      const s = round.scores.find((x) => x.playerId === p.id);
      const rawCards = s?.rawCards ?? 0;
      const eff = getEffectiveScore(rawCards, cfg, round.useMultiplier);
      return { playerId: p.id, ...eff };
    });

    res.json({
      round: { id: round.id, sessionId: round.sessionId, useMultiplier: round.useMultiplier, createdAt: round.createdAt, updatedAt: round.updatedAt },
      players: round.session.players,
      scores,
    });
  });

  router.patch('/rounds/:roundId', async (req, res) => {
    const { roundId } = req.params;
    const body = upsertRoundSchema.parse(req.body);

    const round = await prisma.round.findUnique({
      where: { id: roundId },
      include: { session: { include: { players: { orderBy: { position: 'asc' } } } }, scores: true },
    });
    if (!round) return res.status(404).json({ error: 'ROUND_NOT_FOUND' });

    const byPlayerId: Record<string, number> = {};
    for (const item of body.scores) {
      byPlayerId[item.playerId] = parseRawCards(item.rawCards);
    }

    const updates = round.session.players.map((p) => ({
      where: { roundId_playerId: { roundId: round.id, playerId: p.id } },
      data: { rawCards: byPlayerId[p.id] ?? 0 },
    }));

    await prisma.$transaction([
      ...updates.map((u) => prisma.roundScore.update(u)),
      prisma.round.update({
        where: { id: round.id },
        data: { useMultiplier: body.useMultiplier ?? round.useMultiplier },
      }),
    ]);
    res.json({ ok: true });
  });

  router.delete('/rounds/:roundId', async (req, res) => {
    const { roundId } = req.params;
    await prisma.round.delete({ where: { id: roundId } }).catch(() => null);
    res.json({ ok: true });
  });

  return router;
}

