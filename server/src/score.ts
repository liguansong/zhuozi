import Decimal from 'decimal.js';

export type MultiplierConfig = {
  doubleThreshold: number;
  tripleThreshold: number;
  quadThreshold: number;
};

export type EffectiveScore = {
  rawCards: number;
  multiplier: 1 | 2 | 3 | 4;
  effectiveCards: number;
  tag: null | 'x2' | 'x3' | 'x4';
};

export function getEffectiveScore(rawCards: number, cfg: MultiplierConfig, useMultiplier: boolean = true): EffectiveScore {
  const raw = Math.max(0, Math.trunc(rawCards));

  if (!useMultiplier) {
    return { rawCards: raw, multiplier: 1, effectiveCards: raw, tag: null };
  }

  const multiplier: 1 | 2 | 3 | 4 =
    raw >= cfg.quadThreshold ? 4 : raw >= cfg.tripleThreshold ? 3 : raw >= cfg.doubleThreshold ? 2 : 1;

  const tag = multiplier === 1 ? null : (`x${multiplier}` as const);
  return { rawCards: raw, multiplier, effectiveCards: raw * multiplier, tag };
}

export type SettlementPlayer = {
  playerId: string;
  effectiveTotalCards: number;
  normalizedCards: number;
  balanceCents: number; // 正数=应收，负数=应付
};

export function computeBalances(params: {
  unitAmount: string | number;
  players: { id: string }[];
  effectiveTotalsByPlayerId: Record<string, number>;
}): SettlementPlayer[] {
  const { players, effectiveTotalsByPlayerId } = params;
  const unit = new Decimal(params.unitAmount);
  const unitCents = unit.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

  const effectiveTotals = players.map((p) => ({
    playerId: p.id,
    effectiveTotalCards: effectiveTotalsByPlayerId[p.id] ?? 0,
  }));

  const minCards = Math.min(...effectiveTotals.map((x) => x.effectiveTotalCards));
  const normalized = effectiveTotals.map((x) => ({
    ...x,
    normalizedCards: x.effectiveTotalCards - minCards,
  }));

  // 按归一化牌数排序
  const sorted = [...normalized].sort((a, b) => a.normalizedCards - b.normalizedCards);

  // 计算每个玩家的净余额（分）
  const balances: Record<string, number> = {};
  players.forEach((p) => {
    balances[p.id] = 0;
  });

  // 规则：输家之间，牌数多的要给牌数少的补差额
  // 同时，所有输家都要给赢家支付自己的牌数
  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i];
    const currentCards = current.normalizedCards;

    // 当前玩家需要支付给所有牌数更少的玩家
    for (let j = 0; j < i; j++) {
      const other = sorted[j];
      const diff = currentCards - other.normalizedCards;
      if (diff > 0) {
        const payCents = diff * unitCents;
        balances[current.playerId] -= payCents;
        balances[other.playerId] += payCents;
      }
    }
  }

  return normalized.map((x) => ({
    playerId: x.playerId,
    effectiveTotalCards: x.effectiveTotalCards,
    normalizedCards: x.normalizedCards,
    balanceCents: balances[x.playerId] ?? 0,
  }));
}

export function centsToYuan(cents: number): string {
  const d = new Decimal(cents).div(100);
  return d.toFixed(2);
}

