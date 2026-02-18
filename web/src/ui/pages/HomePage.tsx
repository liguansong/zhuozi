import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Button, List, Typography, Space, Alert, Select, Tag } from 'antd';
import { PlusOutlined, ClockCircleOutlined } from '@ant-design/icons';
import { Api, SessionListItem } from '../../api';

const { Title, Text } = Typography;

function fmtTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export function HomePage() {
  const [sessions, setSessions] = useState<SessionListItem[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'time' | 'name'>('time');

  useEffect(() => {
    let alive = true;
    Api.listSessions()
      .then((r) => {
        if (!alive) return;
        setSessions(r.sessions);
      })
      .catch((e) => setErr(String(e?.message || e)));
    return () => {
      alive = false;
    };
  }, []);

  const sortedSessions = useMemo(() => {
    if (!sessions) return null;
    const sorted = [...sessions];
    if (sortBy === 'time') {
      sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    }
    return sorted;
  }, [sessions, sortBy]);

  return (
    <div className="page">
      <Card style={{ marginBottom: 16 }}>
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <div>
            <Title level={4} style={{ margin: 0 }}>锄大地记牌</Title>
          </div>
          <Link to="/new">
            <Button type="primary" icon={<PlusOutlined />}>新开局</Button>
          </Link>
        </Space>
      </Card>

      <Card 
        title="所有开局"
        extra={
          sortedSessions && sortedSessions.length > 0 ? (
            <Select
              value={sortBy}
              onChange={setSortBy}
              style={{ width: 120 }}
              size="small"
            >
              <Select.Option value="time">按时间</Select.Option>
              <Select.Option value="name">按名称</Select.Option>
            </Select>
          ) : null
        }
      >
        {err ? (
          <Alert message="加载失败" description={err} type="error" showIcon />
        ) : !sortedSessions ? (
          <div style={{ textAlign: 'center', padding: '20px' }}>加载中…</div>
        ) : sortedSessions.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '20px', color: 'rgba(0,0,0,0.45)' }}>
            还没有开局，点击右上角“新开局”
          </div>
        ) : (
          <List
            dataSource={sortedSessions}
            renderItem={(s, idx) => (
              <List.Item>
                <Link to={`/s/${s.id}`} style={{ width: '100%', display: 'block' }}>
                  <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                    <div style={{ flex: 1 }}>
                      <Space>
                        <div style={{ fontWeight: 600 }}>{s.name}</div>
                        {idx === 0 && sortBy === 'time' && (
                          <Tag color="blue" icon={<ClockCircleOutlined />}>最新</Tag>
                        )}
                      </Space>
                      <div>
                        <Text type="secondary" style={{ fontSize: 12 }}>ID：{s.id}</Text>
                      </div>
                    </div>
                    <Text type="secondary" style={{ fontSize: 12 }}>{fmtTime(s.createdAt)}</Text>
                  </Space>
                </Link>
              </List.Item>
            )}
          />
        )}
      </Card>
    </div>
  );
}

