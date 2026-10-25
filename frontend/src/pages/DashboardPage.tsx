import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, Empty, Progress, Row, Spin, Statistic, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import dayjs from 'dayjs';
import { useCalls, useStats } from '../api/hooks';
import type { CallFilters, CallListItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import FiltersBar from '../components/FiltersBar';
import ScoreBadge from '../components/ScoreBadge';
import { colors } from '../theme';
import { formatDateTime, formatPercent, scoreColor } from '../utils/format';
import { CRITERIA, CRITERION_MAX } from '../utils/labels';

interface StatCardProps {
  title: string;
  value: number | null | undefined;
  color?: string;
  precision?: number;
  hint?: string;
}

function StatCard({ title, value, color, precision, hint }: StatCardProps) {
  return (
    <Card>
      <Statistic
        title={title}
        value={value == null ? '—' : value}
        precision={value == null ? undefined : precision}
        valueStyle={{ color, fontWeight: 600 }}
      />
      <Typography.Text type="secondary">{hint ?? ' '}</Typography.Text>
    </Card>
  );
}

export default function DashboardPage() {
  const { isSupervisor } = useAuth();
  const [filters, setFilters] = useState<CallFilters>({});

  // список версий берём из запроса без фильтра по версии, иначе после выбора версии остальные пропадут
  const { analyzer_version: _ignored, ...baseFilters } = filters;
  const versionsQuery = useStats(baseFilters);
  const statsQuery = useStats(filters);
  const lowCallsQuery = useCalls({ ...filters, status: 'done' });

  const stats = statsQuery.data;
  const versions = (versionsQuery.data?.analyzer_versions ?? [])
    .map((item) => item.version)
    .filter((version) => version !== 'unknown');

  const lowCalls = (lowCallsQuery.data ?? [])
    .filter((call) => call.final_score != null)
    .sort((a, b) => (a.final_score ?? 0) - (b.final_score ?? 0))
    .slice(0, 5);

  const lowColumns: ColumnsType<CallListItem> = [
    {
      title: 'Файл',
      dataIndex: 'original_filename',
      ellipsis: true,
      render: (name: string, row) => <Link to={`/calls/${row.id}`}>{name || `Звонок #${row.id}`}</Link>,
    },
    ...(isSupervisor
      ? ([{ title: 'Консультант', dataIndex: ['consultant', 'name'], ellipsis: true }] as ColumnsType<CallListItem>)
      : []),
    { title: 'Дата', dataIndex: 'called_at', width: 150, render: (value: string) => formatDateTime(value) },
    { title: 'Итог', dataIndex: 'final_score', width: 90, render: (value: number | null) => <ScoreBadge value={value} /> },
  ];

  const byDay = (stats?.by_day ?? []).map((item) => ({
    day: dayjs(item.day).format('DD.MM'),
    score: item.avg_score,
    calls: item.calls,
  }));

  const radarData = (stats?.criteria ?? []).map((item) => ({
    label: CRITERIA.find((c) => c.key === item.key)?.short ?? item.label,
    value: item.avg ?? 0,
  }));

  const byConsultant = (stats?.by_consultant ?? []).map((item) => ({
    name: item.name,
    score: item.avg_score ?? 0,
    calls: item.calls,
  }));

  const maxFlag = Math.max(1, ...(stats?.flag_types ?? []).map((item) => item.count));

  return (
    <div>
      <div className="page-header">
        <Typography.Title level={3} style={{ margin: 0 }}>
          Дашборд
        </Typography.Title>
      </div>

      <Card style={{ marginBottom: 16 }}>
        <FiltersBar value={filters} onChange={setFilters} versions={versions} />
      </Card>

      {statsQuery.isLoading && (
        <div className="fullscreen-center">
          <Spin size="large" />
        </div>
      )}

      {stats && stats.overall.calls === 0 && (
        <Card>
          <Empty description="Нет обработанных звонков за выбранный период">
            <Link to="/calls">
              <Button type="primary">Перейти к звонкам</Button>
            </Link>
          </Empty>
        </Card>
      )}

      {stats && stats.overall.calls > 0 && (
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} xl={6}>
            <StatCard title="Оценено звонков" value={stats.overall.calls} />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              title="Средний итоговый балл"
              value={stats.overall.avg_score}
              precision={1}
              color={scoreColor(stats.overall.avg_score)}
              hint="из 10"
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              title="Анализ текста (LLM)"
              value={stats.overall.avg_text_score}
              precision={1}
              color={scoreColor(stats.overall.avg_text_score)}
              hint="средний балл"
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              title="Тон голоса"
              value={stats.overall.avg_emotion_score}
              precision={1}
              color={scoreColor(stats.overall.avg_emotion_score)}
              hint={`негатив в голосе: ${formatPercent(stats.overall.avg_negative_share)}`}
            />
          </Col>

          <Col xs={24} xl={14}>
            <Card title="Динамика среднего балла">
              <ResponsiveContainer width="100%" height={300}>
                <ComposedChart data={byDay} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="day" />
                  <YAxis yAxisId="score" domain={[0, 10]} />
                  <YAxis yAxisId="calls" orientation="right" allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar yAxisId="calls" dataKey="calls" name="Звонков" fill="#BFDBFE" barSize={28} />
                  <Line
                    yAxisId="score"
                    type="monotone"
                    dataKey="score"
                    name="Средний балл"
                    stroke={colors.navyLight}
                    strokeWidth={3}
                    dot={{ r: 4 }}
                    connectNulls
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          <Col xs={24} xl={10}>
            <Card title={`Критерии оценки (из ${CRITERION_MAX})`}>
              <ResponsiveContainer width="100%" height={300}>
                <RadarChart data={radarData} outerRadius="72%">
                  <PolarGrid stroke="#CBD5E1" />
                  <PolarAngleAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <PolarRadiusAxis angle={90} domain={[0, CRITERION_MAX]} tickCount={6} />
                  <Radar
                    name="Среднее"
                    dataKey="value"
                    stroke={colors.primary}
                    fill={colors.primary}
                    fillOpacity={0.35}
                  />
                  <Tooltip />
                </RadarChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          {isSupervisor && byConsultant.length > 0 && (
            <Col xs={24} xl={12}>
              <Card title="Средний балл по консультантам">
                <ResponsiveContainer width="100%" height={Math.max(220, byConsultant.length * 48)}>
                  <BarChart data={byConsultant} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" domain={[0, 10]} />
                    <YAxis type="category" dataKey="name" width={150} />
                    <Tooltip
                      formatter={(value, _name, item) => [
                        `${Number(value).toFixed(1)} (звонков: ${item?.payload?.calls ?? 0})`,
                        'Средний балл',
                      ]}
                    />
                    <Bar dataKey="score" name="Средний балл" fill={colors.primary} radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </Col>
          )}

          <Col xs={24} xl={isSupervisor && byConsultant.length > 0 ? 12 : 24}>
            <Card title="Чаще всего встречающиеся флаги">
              {stats.flag_types.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Флагов нет" />
              ) : (
                stats.flag_types.map((item) => (
                  <div key={item.type} style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Typography.Text>{item.type}</Typography.Text>
                      <Typography.Text strong>{item.count}</Typography.Text>
                    </div>
                    <Progress percent={(item.count / maxFlag) * 100} showInfo={false} size="small" strokeColor={colors.warn} />
                  </div>
                ))
              )}
            </Card>
          </Col>

          <Col xs={24}>
            <Card title="Звонки с самой низкой оценкой">
              <Table<CallListItem>
                rowKey="id"
                size="small"
                columns={lowColumns}
                dataSource={lowCalls}
                pagination={false}
                loading={lowCallsQuery.isLoading}
                locale={{ emptyText: 'Нет данных' }}
              />
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
}
