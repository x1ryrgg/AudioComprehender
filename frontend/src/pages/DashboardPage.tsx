import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Card, Col, Empty, List, Progress, Row, Select, Space, Spin, Statistic, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { QuestionCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { useIssuesStats } from '../api/hooks';
import type { BadCall, CallFilters, DepartmentIssues, IssueItem } from '../api/types';
import FiltersBar from '../components/FiltersBar';
import ScoreBadge from '../components/ScoreBadge';
import { colors } from '../theme';
import { formatDateTime, scoreColor } from '../utils/format';
import { CRITERION_MAX } from '../utils/labels';

const { Text, Paragraph, Title } = Typography;

const THRESHOLDS = [4, 5, 6, 7];
const TOP_KIND_LABELS: Record<string, string> = {
  risky: 'Рискованная формулировка',
  unanswered: 'Вопрос без ответа',
  flag: 'Замечание',
};

interface StatCardProps {
  title: string;
  value: number;
  hint?: string;
  color?: string;
}

function StatCard({ title, value, hint, color }: StatCardProps) {
  return (
    <Card>
      <Statistic title={title} value={value} valueStyle={{ color, fontWeight: 600 }} />
      <Text type="secondary">{hint ?? ' '}</Text>
    </Card>
  );
}

interface IssueListProps {
  title: string;
  icon: ReactNode;
  items: IssueItem[];
  emptyText: string;
}

// Список цитат или вопросов: с отделом, датой, оценкой звонка и ссылкой на звонок
function IssueList({ title, icon, items, emptyText }: IssueListProps) {
  return (
    <Card title={<Space>{icon}{title}</Space>}>
      <List<IssueItem>
        size="small"
        dataSource={items}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} /> }}
        pagination={items.length > 6 ? { pageSize: 6, size: 'small' } : false}
        renderItem={(item) => (
          <List.Item>
            <div style={{ width: '100%' }}>
              <Paragraph style={{ marginBottom: 4 }}>{item.text}</Paragraph>
              <Space size={8} wrap>
                <Tag>{item.department}</Tag>
                <Text type="secondary">{formatDateTime(item.called_at)}</Text>
                <ScoreBadge value={item.final_score} />
                <Link to={`/calls/${item.call_id}`}>Открыть звонок</Link>
              </Space>
            </div>
          </List.Item>
        )}
      />
    </Card>
  );
}

export default function DashboardPage() {
  const [filters, setFilters] = useState<CallFilters>({});
  const [threshold, setThreshold] = useState(5);

  const { data, isLoading, isError } = useIssuesStats({ ...filters, threshold });

  const versions = (data?.analyzer_versions ?? []).map((item) => item.version).filter((v) => v !== 'unknown');
  const overall = data?.overall;
  const maxFlag = Math.max(1, ...(data?.flag_types ?? []).map((item) => item.count));

  const departmentColumns: ColumnsType<DepartmentIssues> = [
    { title: 'Отдел', dataIndex: 'name', ellipsis: true },
    { title: 'Звонков', dataIndex: 'calls', width: 90 },
    {
      title: 'Плохих звонков',
      key: 'bad',
      width: 190,
      render: (_, row) => (
        <div>
          <Text>
            {row.bad_calls} из {row.calls}
          </Text>
          <Progress
            percent={Math.round(row.bad_share * 100)}
            size="small"
            strokeColor={colors.bad}
            format={(percent) => `${percent}%`}
          />
        </div>
      ),
    },
    { title: 'Рискованные', dataIndex: 'risky_calls', width: 120 },
    { title: 'Вопросы без ответа', dataIndex: 'unanswered_calls', width: 160 },
  ];

  const badCallColumns: ColumnsType<BadCall> = [
    {
      title: 'Файл',
      dataIndex: 'original_filename',
      ellipsis: true,
      render: (name: string, row) => <Link to={`/calls/${row.id}`}>{name || `Звонок #${row.id}`}</Link>,
    },
    { title: 'Отдел', dataIndex: ['department', 'name'], ellipsis: true, width: 200 },
    { title: 'Дата', dataIndex: 'called_at', width: 150, render: (value: string) => formatDateTime(value) },
    { title: 'Итог', dataIndex: 'final_score', width: 90, render: (value: number | null) => <ScoreBadge value={value} /> },
    {
      title: 'Замечания',
      dataIndex: 'flag_types',
      width: 260,
      render: (types: string[]) => (
        <Space size={[4, 4]} wrap>
          {types.map((type) => (
            <Tag key={type} color="warning">
              {type}
            </Tag>
          ))}
        </Space>
      ),
    },
    {
      title: 'Главная проблема',
      key: 'top',
      ellipsis: true,
      render: (_, row) => (row.top_issue ? `${TOP_KIND_LABELS[row.top_kind] ?? 'Замечание'}: ${row.top_issue}` : '—'),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <Title level={3} style={{ margin: 0 }}>
            Аналитика
          </Title>
          <Text type="secondary">Плохие звонки и ошибки в консультациях: что исправлять в первую очередь</Text>
        </div>
      </div>

      <Card style={{ marginBottom: 16 }}>
        <Space wrap size={[16, 12]}>
          <FiltersBar value={filters} onChange={setFilters} versions={versions} />
          <Space>
            <Text type="secondary">Плохой звонок: оценка ниже</Text>
            <Select
              value={threshold}
              onChange={setThreshold}
              style={{ width: 90 }}
              options={THRESHOLDS.map((value) => ({ value, label: String(value) }))}
            />
          </Space>
        </Space>
      </Card>

      {isLoading && (
        <div className="fullscreen-center">
          <Spin size="large" />
        </div>
      )}

      {isError && <Alert type="error" showIcon message="Не удалось загрузить аналитику" />}

      {data && overall && overall.calls === 0 && (
        <Card>
          <Empty description="Нет обработанных звонков за выбранный период" />
        </Card>
      )}

      {data && overall && overall.calls > 0 && (
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} xl={6}>
            <StatCard title="Оценено звонков" value={overall.calls} />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              title="Плохих звонков"
              value={overall.bad_calls}
              hint={`${Math.round(overall.bad_share * 100)}% от всех (оценка ниже ${data.threshold})`}
              color={overall.bad_calls > 0 ? colors.bad : colors.good}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              title="С рискованными формулировками"
              value={overall.risky_calls}
              hint="гарантии, грубость, лишние данные"
              color={overall.risky_calls > 0 ? colors.warn : colors.good}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              title="С вопросами без ответа"
              value={overall.unanswered_calls}
              hint="абитуриент не получил ответа"
              color={overall.unanswered_calls > 0 ? colors.warn : colors.good}
            />
          </Col>

          {overall.bad_calls === 0 && (
            <Col xs={24}>
              <Alert type="success" showIcon message="За выбранный период плохих звонков нет" />
            </Col>
          )}

          <Col xs={24} xl={12}>
            <Card title="Плохие звонки по отделам">
              <Table<DepartmentIssues>
                rowKey="department_id"
                size="small"
                columns={departmentColumns}
                dataSource={data.by_department}
                pagination={false}
                scroll={{ x: 600 }}
              />
            </Card>
          </Col>

          <Col xs={24} md={12} xl={7}>
            <Card title="Слабые места в плохих звонках">
              {data.weak_criteria.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Плохих звонков нет" />
              ) : (
                data.weak_criteria.map((item) => (
                  <div key={item.key} style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Text>{item.label}</Text>
                      <Text strong>
                        {item.avg.toFixed(1)} / {CRITERION_MAX}
                      </Text>
                    </div>
                    <Progress
                      percent={(item.avg / CRITERION_MAX) * 100}
                      showInfo={false}
                      size="small"
                      strokeColor={scoreColor(item.avg * 2)}
                    />
                  </div>
                ))
              )}
            </Card>
          </Col>

          <Col xs={24} md={12} xl={5}>
            <Card title="Типы замечаний">
              {data.flag_types.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Замечаний нет" />
              ) : (
                data.flag_types.map((item) => (
                  <div key={item.type} style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <Text>{item.type}</Text>
                      <Text strong>{item.count}</Text>
                    </div>
                    <Progress percent={(item.count / maxFlag) * 100} showInfo={false} size="small" strokeColor={colors.warn} />
                  </div>
                ))
              )}
            </Card>
          </Col>

          <Col xs={24} xl={12}>
            <IssueList
              title="Рискованные формулировки"
              icon={<WarningOutlined style={{ color: colors.bad }} />}
              items={data.risky_statements}
              emptyText="Рискованных формулировок не найдено"
            />
          </Col>
          <Col xs={24} xl={12}>
            <IssueList
              title="Вопросы без ответа"
              icon={<QuestionCircleOutlined style={{ color: colors.warn }} />}
              items={data.unanswered_questions}
              emptyText="Все вопросы получили ответ"
            />
          </Col>

          <Col xs={24}>
            <Card title="Плохие звонки: разобрать в первую очередь">
              <Table<BadCall>
                rowKey="id"
                size="small"
                columns={badCallColumns}
                dataSource={data.bad_calls}
                pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
                scroll={{ x: 1000 }}
                locale={{ emptyText: 'Плохих звонков нет' }}
              />
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
}
