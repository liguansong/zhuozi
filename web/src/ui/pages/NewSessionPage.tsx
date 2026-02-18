import { useMemo, useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Card, Button, Input, Row, Col, Space, Alert, Typography, Tag } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Api } from '../../api';

const { Title, Text } = Typography;

function todayName() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function NewSessionPage() {
  const nav = useNavigate();
  const [name, setName] = useState(todayName());
  const [p1, setP1] = useState('玩家1');
  const [p2, setP2] = useState('玩家2');
  const [p3, setP3] = useState('玩家3');
  const [p4, setP4] = useState('玩家4');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  
  // 从localStorage加载常用玩家名称
  const [presetPlayers, setPresetPlayers] = useState<string[][]>(() => {
    try {
      const saved = localStorage.getItem('zhuozi:presetPlayers');
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      // 兼容旧格式（字符串数组）和新格式（字符串数组的数组）
      if (Array.isArray(parsed) && parsed.length > 0) {
        if (typeof parsed[0] === 'string') {
          // 旧格式，转换为新格式
          return [parsed];
        }
        return parsed;
      }
      return [];
    } catch {
      return [];
    }
  });

  // 保存常用玩家名称（在提交成功后）
  function savePresetPlayers() {
    const players = [p1, p2, p3, p4].map((x) => x.trim()).filter(Boolean);
    if (players.length === 4) {
      const playersStr = players.join(',');
      const existing = presetPlayers.filter((p) => p.join(',') !== playersStr);
      const updated = [...existing, players].slice(-10); // 最多保存10个
      localStorage.setItem('zhuozi:presetPlayers', JSON.stringify(updated));
      setPresetPlayers(updated);
    }
  }

  function loadPreset(players: string[]) {
    if (players.length >= 4) {
      setP1(players[0]);
      setP2(players[1]);
      setP3(players[2]);
      setP4(players[3]);
    }
  }

  const canSubmit = useMemo(() => {
    const ps = [p1, p2, p3, p4].map((x) => x.trim()).filter(Boolean);
    return ps.length === 4 && !loading;
  }, [p1, p2, p3, p4, loading]);

  async function submit() {
    setErr(null);
    setLoading(true);
    try {
      const r = await Api.createSession({
        name: name.trim() || undefined,
        players: [p1, p2, p3, p4].map((x) => x.trim() || '玩家'),
      });
      savePresetPlayers(); // 保存常用玩家组合
      nav(`/s/${r.session.id}`);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page">
      <Card style={{ marginBottom: 16 }}>
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <div>
            <Title level={4} style={{ margin: 0 }}>新开局</Title>
            <Text type="secondary" style={{ fontSize: 12 }}>输入 4 位参局人姓名</Text>
          </div>
          <Link to="/">
            <Button icon={<ArrowLeftOutlined />}>返回首页</Button>
          </Link>
        </Space>
      </Card>

      <Card>
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          <Row gutter={16} align="bottom">
            <Col flex="1" xs={24} sm={16}>
              <div>
                <Text strong style={{ display: 'block', marginBottom: 8 }}>当局名称（默认：当前日期）</Text>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={todayName()} />
              </div>
            </Col>
            <Col xs={24} sm={8}>
              <Button type="primary" block size="large" disabled={!canSubmit} loading={loading} onClick={submit}>
                开始
              </Button>
            </Col>
          </Row>

          {presetPlayers.length > 0 && (
            <div>
              <Text strong style={{ display: 'block', marginBottom: 8 }}>常用玩家组合</Text>
              <Space wrap>
                {presetPlayers.map((preset, idx) => {
                  const players = typeof preset === 'string' ? [preset] : preset;
                  if (players.length < 4) return null;
                  return (
                    <Tag
                      key={idx}
                      style={{ cursor: 'pointer', padding: '4px 8px' }}
                      onClick={() => loadPreset(players)}
                    >
                      {players.join('、')}
                    </Tag>
                  );
                })}
              </Space>
            </div>
          )}

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Input addonBefore="玩家 1" value={p1} onChange={(e) => setP1(e.target.value)} />
            </Col>
            <Col xs={24} sm={12}>
              <Input addonBefore="玩家 2" value={p2} onChange={(e) => setP2(e.target.value)} />
            </Col>
            <Col xs={24} sm={12}>
              <Input addonBefore="玩家 3" value={p3} onChange={(e) => setP3(e.target.value)} />
            </Col>
            <Col xs={24} sm={12}>
              <Input addonBefore="玩家 4" value={p4} onChange={(e) => setP4(e.target.value)} />
            </Col>
          </Row>

          {err && <Alert message="创建失败" description={err} type="error" showIcon />}

          <Text type="secondary" style={{ fontSize: 12 }}>
            默认倍数：2 倍=8 张，3 倍=10 张，4 倍=13 张（开局后可修改）
          </Text>
        </Space>
      </Card>
    </div>
  );
}

