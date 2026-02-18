import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Card, Input, Switch, Table, Modal, Tag, Space, Row, Col, message, Alert, Tooltip, Statistic, Divider, Popover, Select, Typography } from 'antd';

const { Text: AntText } = Typography;
import { SettingOutlined, HomeOutlined, ReloadOutlined, EditOutlined, DeleteOutlined, CrownOutlined, CopyOutlined, BarChartOutlined } from '@ant-design/icons';
import { Api, Player, Round, SessionDetail } from '../../api';

function fmtTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

function moneyClass(yuan: string) {
  const n = Number(yuan);
  if (!Number.isFinite(n)) return '';
  if (n > 0) return 'pos';
  if (n < 0) return 'neg';
  return '';
}

// 播放音效（使用Web Audio API生成简单音调）
function playSound(frequency: number = 440, duration: number = 200) {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.frequency.value = frequency;
    oscillator.type = 'sine';
    
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration / 1000);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + duration / 1000);
  } catch (e) {
    // 忽略错误，某些浏览器可能不支持
  }
}

// 震动反馈
function vibrate(pattern: number | number[] = 50) {
  if ('vibrate' in navigator) {
    navigator.vibrate(pattern);
  }
}

// 复制文本到剪贴板
async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    // 降级方案
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.select();
    try {
      document.execCommand('copy');
      document.body.removeChild(textArea);
      return true;
    } catch (e2) {
      document.body.removeChild(textArea);
      return false;
    }
  }
}

type AchievementItem = {
  id: string;
  title: string;
  desc: string;
  target: number;
  progress: number;
  unlocked: boolean;
};

type PlayerAchievementResult = {
  stats: {
    winStreak: number;
    x2Streak: number;
    x3PlusStreak: number;
    maxCardsStreak: number;
    totalWins: number;
    totalX2: number;
    totalX3: number;
    totalX4: number;
    balanceYuan: number;
  };
  items: AchievementItem[];
};

function sortRoundsDesc(rounds: Round[]) {
  return [...rounds].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function scoreOf(round: Round, playerId: string) {
  return round.scores.find((s) => s.playerId === playerId) ?? null;
}

function computePlayerAchievements(params: {
  rounds: Round[];
  playerId: string;
  balanceYuan?: string;
}): PlayerAchievementResult {
  const roundsDesc = sortRoundsDesc(params.rounds);
  const balanceYuan = Number(params.balanceYuan ?? 0);

  const streak = (pred: (r: Round) => boolean) => {
    let n = 0;
    for (const r of roundsDesc) {
      if (pred(r)) n++;
      else break;
    }
    return n;
  };

  const count = (pred: (r: Round) => boolean) => {
    let n = 0;
    for (const r of roundsDesc) if (pred(r)) n++;
    return n;
  };

  const winStreak = streak((r) => (scoreOf(r, params.playerId)?.rawCards ?? 0) === 0);
  const x2Streak = streak((r) => scoreOf(r, params.playerId)?.tag === 'x2');
  const x3PlusStreak = streak((r) => {
    const t = scoreOf(r, params.playerId)?.tag;
    return t === 'x3' || t === 'x4';
  });
  const maxCardsStreak = streak((r) => {
    const s = scoreOf(r, params.playerId);
    if (!s) return false;
    const max = Math.max(...r.scores.map((x) => x.rawCards));
    if (max <= 0) return false;
    return s.rawCards === max;
  });

  const totalWins = count((r) => (scoreOf(r, params.playerId)?.rawCards ?? 0) === 0);
  const totalX2 = count((r) => scoreOf(r, params.playerId)?.tag === 'x2');
  const totalX3 = count((r) => scoreOf(r, params.playerId)?.tag === 'x3');
  const totalX4 = count((r) => scoreOf(r, params.playerId)?.tag === 'x4');

  const mk = (x: { id: string; title: string; desc: string; value: number; target: number }): AchievementItem => ({
    id: x.id,
    title: x.title,
    desc: x.desc,
    target: x.target,
    progress: Math.min(x.value, x.target),
    unlocked: x.value >= x.target,
  });

  const items: AchievementItem[] = [
    mk({ id: 'win_streak_3', title: '手气爆棚', desc: '连赢 3 把（本局从最近开始连续算）', value: winStreak, target: 3 }),
    mk({ id: 'win_streak_5', title: '连胜上头', desc: '连赢 5 把', value: winStreak, target: 5 }),
    mk({ id: 'win_streak_8', title: '无敌是多么寂寞', desc: '连赢 8 把', value: winStreak, target: 8 }),

    mk({ id: 'x2_streak_2', title: '连中双倍', desc: '连续 2 把被记到 x2', value: x2Streak, target: 2 }),
    mk({ id: 'x2_streak_4', title: '双倍常客', desc: '连续 4 把被记到 x2', value: x2Streak, target: 4 }),
    mk({ id: 'x3plus_streak_2', title: '高倍受害者', desc: '连续 2 把被记到 x3 或 x4', value: x3PlusStreak, target: 2 }),
    mk({ id: 'x4_once', title: '爆炸现场', desc: '任意一把被记到 x4', value: totalX4, target: 1 }),

    mk({ id: 'total_wins_10', title: '赢麻了', desc: '累计赢 10 把', value: totalWins, target: 10 }),
    mk({ id: 'total_x2_10', title: '双倍收藏家', desc: '累计 10 次 x2', value: totalX2, target: 10 }),
    mk({ id: 'total_x3_5', title: '三倍收藏家', desc: '累计 5 次 x3', value: totalX3, target: 5 }),

    mk({ id: 'max_cards_streak_2', title: '背锅侠', desc: '连续 2 把成为“牌最多的人”', value: maxCardsStreak, target: 2 }),
    mk({ id: 'max_cards_streak_3', title: '锅王', desc: '连续 3 把成为“牌最多的人”', value: maxCardsStreak, target: 3 }),

    mk({ id: 'money_plus_100', title: '小赚一笔', desc: '当前净赢 ≥ 100 元', value: Math.max(0, Math.trunc(balanceYuan)), target: 100 }),
    mk({ id: 'money_plus_500', title: '大赢家', desc: '当前净赢 ≥ 500 元', value: Math.max(0, Math.trunc(balanceYuan)), target: 500 }),
    mk({ id: 'money_minus_200', title: '交学费', desc: '当前净输 ≥ 200 元', value: Math.max(0, Math.trunc(-balanceYuan)), target: 200 }),
  ];

  return {
    stats: {
      winStreak,
      x2Streak,
      x3PlusStreak,
      maxCardsStreak,
      totalWins,
      totalX2,
      totalX3,
      totalX4,
      balanceYuan: Number.isFinite(balanceYuan) ? balanceYuan : 0,
    },
    items,
  };
}

export function SessionPage() {
  const { sessionId } = useParams();
  const [data, setData] = useState<SessionDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [normalize, setNormalize] = useState(true);

  const [unitAmount, setUnitAmount] = useState<string>('');
  const [doubleT, setDoubleT] = useState<string>('');
  const [tripleT, setTripleT] = useState<string>('');
  const [quadT, setQuadT] = useState<string>('');

  const savingRef = useRef<number | null>(null);

  const [roundInputs, setRoundInputs] = useState<Record<string, string>>({});
  const [roundUseMultiplier, setRoundUseMultiplier] = useState(true);
  const [roundSubmitting, setRoundSubmitting] = useState(false);
  const [roundError, setRoundError] = useState<string | null>(null);

  const [modalRound, setModalRound] = useState<Round | null>(null);
  const [modalInputs, setModalInputs] = useState<Record<string, string>>({});
  const [modalUseMultiplier, setModalUseMultiplier] = useState(true);
  const [modalBusy, setModalBusy] = useState(false);

  const [showSettings, setShowSettings] = useState(false);
  const [showAddRound, setShowAddRound] = useState(false);
  const [showStats, setShowStats] = useState(false);

  async function refresh() {
    if (!sessionId) return;
    try {
      const r = await Api.getSession(sessionId);
      setData(r);
      setErr(null);
    } catch (e: any) {
      setErr(String(e?.message || e));
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    if (!data) return;
    setUnitAmount(String(data.session.unitAmount ?? ''));
    setDoubleT(String(data.session.doubleThreshold ?? ''));
    setTripleT(String(data.session.tripleThreshold ?? ''));
    setQuadT(String(data.session.quadThreshold ?? ''));
  }, [data?.session.id]);

  useEffect(() => {
    if (!sessionId) return;
    const t = window.setInterval(() => {
      refresh();
    }, 5000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  function scheduleSave(patch: Partial<SessionDetail['session']>) {
    if (!sessionId) return;
    if (savingRef.current) window.clearTimeout(savingRef.current);
    savingRef.current = window.setTimeout(async () => {
      try {
        await Api.patchSession(sessionId, patch);
        await refresh();
      } catch (e: any) {
        setErr(String(e?.message || e));
      }
    }, 450);
  }

  const playersById = useMemo(() => {
    const m = new Map<string, Player>();
    data?.players.forEach((p) => m.set(p.id, p));
    return m;
  }, [data?.players]);

  const totalsById = useMemo(() => {
    const m = new Map<string, SessionDetail['totals'][number]>();
    data?.totals.forEach((t) => m.set(t.playerId, t));
    return m;
  }, [data?.totals]);

  useEffect(() => {
    if (!data) return;
    const init: Record<string, string> = {};
    data.players.forEach((p) => (init[p.id] = ''));
    setRoundInputs(init);
    setRoundUseMultiplier(true);
  }, [data?.session.id]);



  // 快捷输入
  function quickInput(playerId: string, value: number) {
    setRoundInputs((s) => ({ ...s, [playerId]: String(value) }));
    playSound(440, 50);
  }

  async function submitRound() {
    if (!data || !sessionId) return;
    setRoundSubmitting(true);
    setRoundError(null);
    setErr(null);
    try {
      // 验证：不能所有玩家都是0
      const allZero = data.players.every((p) => {
        const v = roundInputs[p.id] ?? '';
        return v === '' || v === '0' || Number(v) === 0;
      });
      if (allZero) {
        setRoundError('不能所有玩家都是0，至少需要有一个玩家有牌数');
        setRoundSubmitting(false);
        return;
      }

      // 验证：如果使用倍数，不允许输入超过13的数字
      if (roundUseMultiplier) {
        for (const p of data.players) {
          const v = roundInputs[p.id] ?? '';
          if (v !== '' && v !== '0') {
            const n = Number(v);
            if (Number.isFinite(n) && n > 13) {
              setRoundError(`使用倍数时，${p.name} 的牌数不能超过13`);
              setRoundSubmitting(false);
              return;
            }
          }
        }
      }

      const scores = data.players.map((p) => {
        const v = roundInputs[p.id] ?? '';
        if (v === '') return { playerId: p.id, rawCards: '' as const };
        const n = Number(v);
        return { playerId: p.id, rawCards: Number.isFinite(n) ? n : 0 };
      });
      await Api.createRound(sessionId, scores, roundUseMultiplier);
      const cleared: Record<string, string> = {};
      data.players.forEach((p) => (cleared[p.id] = ''));
      setRoundInputs(cleared);
      setRoundUseMultiplier(true);
      setRoundError(null);
      setShowAddRound(false);
      playSound(523, 150); // C5音调
      vibrate(50);
      await refresh();
      // 成就解锁时播放音效
      setTimeout(() => {
        const newlyUnlocked = achievements ? Object.values(achievements).flatMap((a) => 
          a.items.filter((it) => it.unlocked)
        ).length : 0;
        if (newlyUnlocked > 0) {
          playSound(659, 200); // E5音调，成就音效
          vibrate([100, 50, 100]);
        }
      }, 500);
    } catch (e: any) {
      setRoundError(String(e?.message || e));
    } finally {
      setRoundSubmitting(false);
    }
  }

  function openRoundModal(r: Round) {
    setModalRound(r);
    const init: Record<string, string> = {};
    r.scores.forEach((s) => (init[s.playerId] = String(s.rawCards)));
    setModalInputs(init);
    setModalUseMultiplier(r.useMultiplier);
  }

  async function saveModal() {
    if (!modalRound) return;
    setModalBusy(true);
    setErr(null);
    try {
      const scores = modalRound.scores.map((s) => {
        const v = modalInputs[s.playerId] ?? '';
        if (v === '') return { playerId: s.playerId, rawCards: '' as const };
        const n = Number(v);
        return { playerId: s.playerId, rawCards: Number.isFinite(n) ? n : 0 };
      });
      await Api.patchRound(modalRound.id, scores, modalUseMultiplier);
      setModalRound(null);
      await refresh();
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setModalBusy(false);
    }
  }

  async function deleteModal() {
    if (!modalRound) return;
    setModalBusy(true);
    setErr(null);
    try {
      await Api.deleteRound(modalRound.id);
      setModalRound(null);
      await refresh();
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setModalBusy(false);
    }
  }

  const achievements = useMemo(() => {
    if (!data) return null;
    const byPlayerId: Record<string, PlayerAchievementResult> = {};
    data.players.forEach((p) => {
      const balanceYuan = totalsById.get(p.id)?.balanceYuan;
      byPlayerId[p.id] = computePlayerAchievements({ rounds: data.rounds ?? [], playerId: p.id, balanceYuan });
    });
    return byPlayerId;
  }, [data, totalsById]);

  // 计算统计数据
  const playerStats = useMemo(() => {
    if (!data) return null;
    const stats: Record<string, {
      winRate: number;
      avgCards: number;
      maxWinStreak: number;
      maxLoseStreak: number;
      highestMoney: number;
      lowestMoney: number;
      totalWins: number;
      totalRounds: number;
    }> = {};
    
    data.players.forEach((p) => {
      const rounds = data.rounds ?? [];
      const playerRounds = rounds.map((r) => {
        const score = r.scores.find((s) => s.playerId === p.id);
        return {
          rawCards: score?.rawCards ?? 0,
          effectiveCards: score?.effectiveCards ?? 0,
        };
      });
      
      const wins = playerRounds.filter((r) => r.rawCards === 0).length;
      const totalRounds = rounds.length;
      const winRate = totalRounds > 0 ? (wins / totalRounds) * 100 : 0;
      
      const cards = playerRounds.map((r) => r.effectiveCards);
      const avgCards = cards.length > 0 ? cards.reduce((a, b) => a + b, 0) / cards.length : 0;
      
      // 计算连胜/连败
      let maxWinStreak = 0;
      let maxLoseStreak = 0;
      let currentWinStreak = 0;
      let currentLoseStreak = 0;
      
      for (const r of playerRounds) {
        if (r.rawCards === 0) {
          currentWinStreak++;
          currentLoseStreak = 0;
          maxWinStreak = Math.max(maxWinStreak, currentWinStreak);
        } else {
          currentLoseStreak++;
          currentWinStreak = 0;
          maxLoseStreak = Math.max(maxLoseStreak, currentLoseStreak);
        }
      }
      
      // 计算历史最高/最低金额（需要遍历所有回合的累计）
      const balanceHistory: number[] = [];
      let runningBalance = 0;
      const unitAmount = data.session.unitAmount ?? 1;
      
      for (const r of rounds) {
        const score = r.scores.find((s) => s.playerId === p.id);
        if (score) {
          // 简化计算，实际应该用完整的balance计算逻辑
          runningBalance -= score.effectiveCards * unitAmount;
          balanceHistory.push(runningBalance);
        }
      }
      
      const currentBalance = Number(totalsById.get(p.id)?.balanceYuan ?? 0);
      balanceHistory.push(currentBalance);
      
      const highestMoney = balanceHistory.length > 0 ? Math.max(...balanceHistory) : 0;
      const lowestMoney = balanceHistory.length > 0 ? Math.min(...balanceHistory) : 0;
      
      stats[p.id] = {
        winRate,
        avgCards,
        maxWinStreak,
        maxLoseStreak,
        highestMoney,
        lowestMoney,
        totalWins: wins,
        totalRounds,
      };
    });
    
    return stats;
  }, [data, totalsById]);

  // 复制结算信息
  async function copySettlement() {
    if (!data) return;
    const lines: string[] = [];
    lines.push(`【${data.session.name}】结算明细`);
    lines.push(`创建时间：${fmtTime(data.session.createdAt)}`);
    lines.push(`回合数：${data.roundsCount}`);
    lines.push('');
    lines.push('玩家结算：');
    data.players.forEach((p) => {
      const t = totalsById.get(p.id);
      const money = t?.balanceYuan ?? '0.00';
      lines.push(`${p.name}：￥${money}`);
    });
    lines.push('');
    lines.push('转账明细：');
    data.transfers.forEach((t) => {
      const from = playersById.get(t.fromPlayerId)?.name ?? t.fromPlayerId;
      const to = playersById.get(t.toPlayerId)?.name ?? t.toPlayerId;
      lines.push(`${from} → ${to}：￥${t.amountYuan}`);
    });
    
    const text = lines.join('\n');
    const success = await copyToClipboard(text);
    if (success) {
      message.success('结算信息已复制到剪贴板');
      playSound(659, 100); // E5音调
    } else {
      message.error('复制失败，请手动复制');
    }
  }

  const scoreboard = useMemo(() => {
    if (!data) return null;
    
    // 计算每个玩家的牌数，找出最少和最多的
    const playerCards: Array<{ playerId: string; cards: number }> = data.players.map((p) => {
      const t = totalsById.get(p.id);
      const cards = normalize ? t?.normalizedCards ?? 0 : t?.effectiveTotalCards ?? 0;
      return { playerId: p.id, cards };
    });
    
    const minCards = Math.min(...playerCards.map((x) => x.cards));
    const maxCards = Math.max(...playerCards.map((x) => x.cards));
    const minCardPlayerIds = new Set(playerCards.filter((x) => x.cards === minCards).map((x) => x.playerId));
    const maxCardPlayerIds = new Set(playerCards.filter((x) => x.cards === maxCards).map((x) => x.playerId));
    
    return (
      <Row gutter={16}>
        {data.players.map((p) => {
          const t = totalsById.get(p.id);
          const cards = normalize ? t?.normalizedCards ?? 0 : t?.effectiveTotalCards ?? 0;
          const money = t?.balanceYuan ?? '0.00';
          const isPositive = Number(money) > 0;
          const isNegative = Number(money) < 0;

          const relatedTransfers = data.transfers.filter(
            (transfer) => transfer.fromPlayerId === p.id || transfer.toPlayerId === p.id
          );

          const playerAchievements = achievements?.[p.id];
          const unlockedItems = playerAchievements ? playerAchievements.items.filter((x) => x.unlocked) : [];
          const displayAchievements = unlockedItems.slice(0, 3);

          // 判断是否为牌最少或最多的玩家
          const isMinCards = minCardPlayerIds.has(p.id);
          const isMaxCards = maxCardPlayerIds.has(p.id);

          return (
            <Col key={p.id} xs={24} sm={12} md={6}>
              <Card className="playerCard">
                <div className="playerName" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>{p.name}</span>
                  {isMinCards && (
                    <CrownOutlined 
                      style={{ 
                        color: '#ffd700', 
                        fontSize: 24,
                        filter: 'drop-shadow(0 2px 4px rgba(255, 215, 0, 0.5))',
                        fontWeight: 'bold'
                      }} 
                    />
                  )}
                  {isMaxCards && (
                    <span style={{ 
                      fontSize: 28,
                      filter: 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3))',
                      display: 'inline-block',
                      lineHeight: 1
                    }}>
                      🐢
                    </span>
                  )}
                </div>
                <div className="playerCards">{cards}</div>
                <div className="playerMoney">
                  <span style={{ color: isPositive ? '#10b981' : isNegative ? '#ef4444' : undefined }}>
                    ￥{money}
                  </span>
                </div>
                {relatedTransfers.length > 0 && (
                  <div className="playerTransfers">
                    {relatedTransfers.map((transfer, idx) => {
                      const from = playersById.get(transfer.fromPlayerId)?.name ?? transfer.fromPlayerId;
                      const to = playersById.get(transfer.toPlayerId)?.name ?? transfer.toPlayerId;
                      const isFrom = transfer.fromPlayerId === p.id;
                      return (
                        <div key={idx} className="playerTransferItem">
                          {isFrom ? (
                            <span style={{ color: '#ef4444' }}>付给 {to}：<strong>￥{transfer.amountYuan}</strong></span>
                          ) : (
                            <span style={{ color: '#10b981' }}>收到 {from}：<strong>￥{transfer.amountYuan}</strong></span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                {displayAchievements.length > 0 && (
                  <div style={{ marginTop: 8, fontSize: 12 }}>
                    {displayAchievements.map((it) => (
                      <Tooltip key={it.id} title={it.desc} placement="bottom">
                        <Tag color="gold" style={{ cursor: 'pointer', marginBottom: 4 }}>
                          {it.title}
                        </Tag>
                      </Tooltip>
                    ))}
                    {unlockedItems.length > displayAchievements.length && (
                      <Tooltip
                        title={unlockedItems
                          .slice(displayAchievements.length)
                          .map((x) => `${x.title}：${x.desc}`)
                          .join('\n')}
                      >
                        <Tag style={{ cursor: 'pointer', marginBottom: 4 }}>更多…</Tag>
                      </Tooltip>
                    )}
                  </div>
                )}
              </Card>
            </Col>
          );
        })}
      </Row>
    );
  }, [achievements, data, totalsById, normalize, playersById]);

  useEffect(() => {
    if (!data || !sessionId || !achievements) return;
    const storageKey = `zhuozi:achievements:unlocked:${sessionId}`;
    let prev: string[] = [];
    try {
      prev = JSON.parse(localStorage.getItem(storageKey) ?? '[]') as string[];
      if (!Array.isArray(prev)) prev = [];
    } catch {
      prev = [];
    }
    const prevSet = new Set(prev);

    const now: string[] = [];
    const newly: { playerName: string; title: string }[] = [];

    for (const p of data.players) {
      const r = achievements[p.id];
      if (!r) continue;
      for (const it of r.items) {
        if (!it.unlocked) continue;
        const key = `${p.id}/${it.id}`;
        now.push(key);
        if (!prevSet.has(key)) newly.push({ playerName: p.name, title: it.title });
      }
    }

    if (newly.length > 0) {
      const toShow = newly.slice(0, 3);
      toShow.forEach((x) => {
        message.success(`${x.playerName} 解锁成就：${x.title}`);
      });
      if (newly.length > toShow.length) {
        message.success(`另外还解锁了 ${newly.length - toShow.length} 个成就`);
      }
    }

    try {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(new Set(now))));
    } catch {
      // ignore
    }
  }, [achievements, data, sessionId]);

  if (err && !data) {
    return (
      <div className="page">
        <Card style={{ marginBottom: 16 }}>
          <Row justify="space-between" align="middle">
            <Col>
              <div className="brand">
                <div className="title">当局</div>
                <div className="sub">加载失败</div>
              </div>
            </Col>
            <Col>
              <Link to="/">
                <Button icon={<HomeOutlined />}>返回首页</Button>
              </Link>
            </Col>
          </Row>
        </Card>
        <Alert message="错误" description={err} type="error" showIcon />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page">
        <Card style={{ marginBottom: 16 }}>
          <Row justify="space-between" align="middle">
            <Col>
              <div className="brand">
                <div className="title">当局</div>
                <div className="sub">加载中…</div>
              </div>
            </Col>
            <Col>
              <Link to="/">
                <Button icon={<HomeOutlined />}>返回首页</Button>
              </Link>
            </Col>
          </Row>
        </Card>
        <Card>加载中…</Card>
      </div>
    );
  }

  return (
    <div className="page">
      {err ? (
        <Alert message="错误" description={err} type="error" showIcon style={{ marginBottom: 16 }} />
      ) : null}

      <Card
        title={
          <div>
            <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 4 }}>{data.session.name}</div>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', fontWeight: 400 }}>
              创建时间：{fmtTime(data.session.createdAt)} · 回合数：{data.roundsCount}
            </div>
          </div>
        }
        extra={
          <Space size="middle">
            <Link to="/">
              <Button icon={<HomeOutlined />}>首页</Button>
            </Link>
            <Button icon={<ReloadOutlined />} onClick={() => refresh()}>立即刷新</Button>
            <Button type="primary" onClick={() => setShowAddRound(true)}>
              添加回合
            </Button>
            <Tooltip title="复制结算信息">
              <Button icon={<CopyOutlined />} onClick={copySettlement}>复制</Button>
            </Tooltip>
            <Tooltip title="数据统计">
              <Button icon={<BarChartOutlined />} onClick={() => setShowStats(true)}>统计</Button>
            </Tooltip>
            <Button icon={<SettingOutlined />} onClick={() => setShowSettings(true)}>
              设置
            </Button>
            <Switch checked={normalize} onChange={setNormalize} checkedChildren="归一化" unCheckedChildren="原始" />
          </Space>
        }
        style={{ marginBottom: 16 }}
      >
        {scoreboard}
      </Card>

      <Card title="回合列表（最新在上）">
        {data.rounds.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '20px', color: 'rgba(0,0,0,0.45)' }}>
            暂无回合
          </div>
        ) : (
          <Table
            dataSource={data.rounds}
            rowKey="id"
            pagination={false}
            size="small"
            onRow={(record) => ({
              onClick: () => openRoundModal(record),
              style: { cursor: 'pointer' },
            })}
            columns={[
              {
                title: '时间',
                dataIndex: 'createdAt',
                key: 'time',
                render: (text: string) => fmtTime(text),
                width: 180,
              },
              ...data.players.map((p) => ({
                title: p.name,
                key: p.id,
                align: 'center' as const,
                render: (_: any, record: Round) => {
                  const s = record.scores.find((sc) => sc.playerId === p.id);
                  const rawCards = s?.rawCards ?? 0;
                  const tag = s?.tag;
                  return (
                    <span>
                      {rawCards}
                      {tag && <Tag color="blue" style={{ marginLeft: 4 }}>{tag}</Tag>}
                    </span>
                  );
                },
              })),
              {
                title: '倍数',
                key: 'multiplier',
                align: 'center' as const,
                render: (_: any, record: Round) => (
                  <Tag color={record.useMultiplier ? 'green' : 'default'}>
                    {record.useMultiplier ? '是' : '否'}
                  </Tag>
                ),
                width: 80,
              },
              {
                title: '操作',
                key: 'action',
                align: 'right' as const,
                render: (_: any, record: Round) => (
                  <Button
                    type="link"
                    size="small"
                    icon={<EditOutlined />}
                    onClick={(e) => {
                      e.stopPropagation();
                      openRoundModal(record);
                    }}
                  >
                    编辑
                  </Button>
                ),
                width: 80,
              },
            ]}
          />
        )}
      </Card>

      <Modal
        title="设置"
        open={showSettings}
        onCancel={() => setShowSettings(false)}
        footer={[
          <Button key="ok" type="primary" onClick={() => setShowSettings(false)}>
            完成
          </Button>,
        ]}
        width={600}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          <div>
            <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>每张金额（元）</label>
            <Input
              type="number"
              value={unitAmount}
              onChange={(e) => {
                setUnitAmount(e.target.value);
                const n = Number(e.target.value);
                if (Number.isFinite(n) && n > 0) scheduleSave({ unitAmount: n });
              }}
              placeholder="请输入每张牌的金额"
            />
          </div>
          <div>
            <div style={{ marginBottom: 12, fontWeight: 500 }}>倍数阈值设置</div>
            <Row gutter={16}>
              <Col span={8}>
                <Input
                  addonBefore="2倍"
                  addonAfter="张"
                  type="number"
                  value={doubleT}
                  onChange={(e) => {
                    setDoubleT(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n > 0) scheduleSave({ doubleThreshold: Math.trunc(n) });
                  }}
                />
              </Col>
              <Col span={8}>
                <Input
                  addonBefore="3倍"
                  addonAfter="张"
                  type="number"
                  value={tripleT}
                  onChange={(e) => {
                    setTripleT(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n > 0) scheduleSave({ tripleThreshold: Math.trunc(n) });
                  }}
                />
              </Col>
              <Col span={8}>
                <Input
                  addonBefore="4倍"
                  addonAfter="张"
                  type="number"
                  value={quadT}
                  onChange={(e) => {
                    setQuadT(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n > 0) scheduleSave({ quadThreshold: Math.trunc(n) });
                  }}
                />
              </Col>
            </Row>
            <div style={{ marginTop: 12, fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>
              倍数规则：当某玩家当回合记牌达到阈值，将按对应倍数计算（例如 9 张若 2 倍阈值=8，则按 18 张计入累计）。
            </div>
          </div>
        </Space>
      </Modal>

      <Modal
        title="添加回合"
        open={showAddRound}
        onCancel={() => {
          if (!roundSubmitting) {
            setShowAddRound(false);
            setRoundError(null);
          }
        }}
        footer={[
          <Button key="cancel" disabled={roundSubmitting} onClick={() => setShowAddRound(false)}>
            取消
          </Button>,
          <Button key="submit" type="primary" loading={roundSubmitting} onClick={submitRound}>
            添加
          </Button>,
        ]}
        width={600}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          {roundError && (
            <Alert message={roundError} type="error" showIcon closable onClose={() => setRoundError(null)} />
          )}
          <div>
            <Switch checked={roundUseMultiplier} onChange={setRoundUseMultiplier} checkedChildren="使用倍数" unCheckedChildren="不使用倍数" />
            <span style={{ marginLeft: 8, color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>赢家可以留空或填 0</span>
          </div>
          <Row gutter={16}>
            {data.players.map((p) => (
              <Col key={p.id} xs={24} sm={12}>
                <Space direction="vertical" style={{ width: '100%' }} size={4}>
                  <Input
                    addonBefore={p.name}
                    placeholder="0"
                    type="number"
                    min={0}
                    max={roundUseMultiplier ? 13 : undefined}
                    value={roundInputs[p.id] ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      // 如果使用倍数且输入超过13，限制为13
                      if (roundUseMultiplier && val !== '' && val !== '0') {
                        const n = Number(val);
                        if (Number.isFinite(n) && n > 13) {
                          setRoundInputs((s) => ({ ...s, [p.id]: '13' }));
                          message.warning(`${p.name} 的牌数不能超过13（使用倍数时）`);
                          return;
                        }
                      }
                      setRoundInputs((s) => ({ ...s, [p.id]: val }));
                    }}
                  />
                  <Space size={4}>
                    <Button size="small" onClick={() => quickInput(p.id, 0)}>0</Button>
                    <Button size="small" onClick={() => quickInput(p.id, 5)}>5</Button>
                    <Button size="small" onClick={() => quickInput(p.id, 8)}>8</Button>
                    <Button size="small" onClick={() => quickInput(p.id, 10)}>10</Button>
                    <Button size="small" onClick={() => quickInput(p.id, 13)}>13</Button>
                  </Space>
                </Space>
              </Col>
            ))}
          </Row>
        </Space>
      </Modal>

      <Modal
        title={`编辑回合 · ${modalRound ? fmtTime(modalRound.createdAt) : ''}`}
        open={!!modalRound}
        onCancel={() => !modalBusy && setModalRound(null)}
        footer={[
          <Button key="delete" danger disabled={modalBusy} onClick={deleteModal} icon={<DeleteOutlined />}>
            删除
          </Button>,
          <Button key="cancel" disabled={modalBusy} onClick={() => setModalRound(null)}>
            取消
          </Button>,
          <Button key="save" type="primary" loading={modalBusy} onClick={saveModal}>
            保存
          </Button>,
        ]}
        width={600}
      >
        {modalRound && (
          <Space direction="vertical" style={{ width: '100%' }} size="large">
            <div>
              <Switch
                checked={modalUseMultiplier}
                onChange={setModalUseMultiplier}
                checkedChildren="使用倍数"
                unCheckedChildren="不使用倍数"
              />
            </div>
            <Row gutter={16}>
              {modalRound.scores.map((s) => {
                const name = playersById.get(s.playerId)?.name ?? s.playerId;
                return (
                  <Col key={s.playerId} xs={24} sm={12}>
                    <Input
                      addonBefore={name}
                      placeholder="0"
                      type="number"
                      value={modalInputs[s.playerId] ?? ''}
                      onChange={(e) => setModalInputs((st) => ({ ...st, [s.playerId]: e.target.value }))}
                    />
                  </Col>
                );
              })}
            </Row>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>
              修改后会自动按当前倍数阈值重新计算展示与累计。
            </div>
          </Space>
        )}
      </Modal>

      <Modal
        title="数据统计"
        open={showStats}
        onCancel={() => setShowStats(false)}
        footer={[
          <Button key="close" onClick={() => setShowStats(false)}>
            关闭
          </Button>,
        ]}
        width={800}
      >
        {playerStats && data ? (
          <Row gutter={16}>
            {data.players.map((p) => {
              const stats = playerStats[p.id];
              const t = totalsById.get(p.id);
              return (
                <Col key={p.id} xs={24} sm={12}>
                  <Card title={p.name} style={{ marginBottom: 16 }}>
                    <Space direction="vertical" style={{ width: '100%' }} size="middle">
                      <Row gutter={16}>
                        <Col span={12}>
                          <Statistic title="胜率" value={stats.winRate} precision={1} suffix="%" />
                        </Col>
                        <Col span={12}>
                          <Statistic title="平均牌数" value={stats.avgCards} precision={1} />
                        </Col>
                        <Col span={12}>
                          <Statistic title="最大连胜" value={stats.maxWinStreak} suffix="把" />
                        </Col>
                        <Col span={12}>
                          <Statistic title="最大连败" value={stats.maxLoseStreak} suffix="把" />
                        </Col>
                        <Col span={12}>
                          <Statistic 
                            title="历史最高金额" 
                            value={stats.highestMoney} 
                            precision={2} 
                            prefix="￥"
                            valueStyle={{ color: '#10b981' }}
                          />
                        </Col>
                        <Col span={12}>
                          <Statistic 
                            title="历史最低金额" 
                            value={stats.lowestMoney} 
                            precision={2} 
                            prefix="￥"
                            valueStyle={{ color: '#ef4444' }}
                          />
                        </Col>
                        <Col span={12}>
                          <Statistic title="总胜场" value={stats.totalWins} suffix={`/${stats.totalRounds}`} />
                        </Col>
                        <Col span={12}>
                          <Statistic 
                            title="当前金额" 
                            value={Number(t?.balanceYuan ?? 0)} 
                            precision={2} 
                            prefix="￥"
                            valueStyle={{ 
                              color: Number(t?.balanceYuan ?? 0) >= 0 ? '#10b981' : '#ef4444' 
                            }}
                          />
                        </Col>
                      </Row>
                    </Space>
                  </Card>
                </Col>
              );
            })}
          </Row>
        ) : (
          <div>加载中...</div>
        )}
      </Modal>
    </div>
  );
}

