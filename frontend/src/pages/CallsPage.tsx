import { useState } from 'react';
import { Link } from 'react-router-dom';
import { App as AntApp, Button, Card, Popconfirm, Space, Table, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DeleteOutlined, ReloadOutlined, UploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useCalls, useDeleteCall, useRetryCall } from '../api/hooks';
import type { CallFilters, CallListItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import FiltersBar from '../components/FiltersBar';
import ScoreBadge from '../components/ScoreBadge';
import StatusTag from '../components/StatusTag';
import UploadCallModal from '../components/UploadCallModal';
import { formatDateTime, formatDuration } from '../utils/format';
import { getErrorMessage } from '../utils/errors';

const compareScore = (a: number | null, b: number | null) => (a ?? -1) - (b ?? -1);

export default function CallsPage() {
  const { isSupervisor } = useAuth();
  const { message } = AntApp.useApp();
  const [filters, setFilters] = useState<CallFilters>({});
  const [uploadOpen, setUploadOpen] = useState(false);

  const { data, isLoading, isFetching, refetch } = useCalls(filters);
  const retry = useRetryCall();
  const remove = useDeleteCall();

  const handleRetry = (id: number) =>
    retry.mutate(id, {
      onSuccess: () => message.success('Звонок поставлен на повторную обработку'),
      onError: (error) => message.error(getErrorMessage(error, 'Не удалось перезапустить обработку')),
    });

  const handleDelete = (id: number) =>
    remove.mutate(id, {
      onSuccess: () => message.success('Звонок удалён'),
      onError: (error) => message.error(getErrorMessage(error, 'Не удалось удалить звонок')),
    });

  const consultantColumn: ColumnsType<CallListItem> = isSupervisor
    ? [{ title: 'Консультант', dataIndex: ['consultant', 'name'], ellipsis: true }]
    : [];

  const columns: ColumnsType<CallListItem> = [
    { title: '№', dataIndex: 'id', width: 70, sorter: (a, b) => a.id - b.id },
    {
      title: 'Файл',
      dataIndex: 'original_filename',
      ellipsis: true,
      render: (name: string, row) => <Link to={`/calls/${row.id}`}>{name || `Звонок #${row.id}`}</Link>,
    },
    ...consultantColumn,
    {
      title: 'Дата звонка',
      dataIndex: 'called_at',
      width: 160,
      defaultSortOrder: 'descend',
      sorter: (a, b) => dayjs(a.called_at).valueOf() - dayjs(b.called_at).valueOf(),
      render: (value: string) => formatDateTime(value),
    },
    { title: 'Длительность', dataIndex: 'duration', width: 120, render: (value: number | null) => formatDuration(value) },
    { title: 'Статус', dataIndex: 'status', width: 160, render: (status: CallListItem['status']) => <StatusTag status={status} /> },
    {
      title: 'Итог',
      dataIndex: 'final_score',
      width: 90,
      sorter: (a, b) => compareScore(a.final_score, b.final_score),
      render: (value: number | null) => <ScoreBadge value={value} />,
    },
    {
      title: 'Текст',
      dataIndex: 'text_score',
      width: 90,
      sorter: (a, b) => compareScore(a.text_score, b.text_score),
      render: (value: number | null) => <ScoreBadge value={value} />,
    },
    {
      title: 'Тон',
      dataIndex: 'emotion_score',
      width: 90,
      sorter: (a, b) => compareScore(a.emotion_score, b.emotion_score),
      render: (value: number | null) => <ScoreBadge value={value} />,
    },
    {
      title: 'Флаги',
      dataIndex: 'flags',
      width: 80,
      render: (flags: string[] | null) =>
        flags?.length ? <Tag color="warning">{flags.length}</Tag> : <Typography.Text type="secondary">0</Typography.Text>,
    },
    {
      title: 'Версия',
      dataIndex: 'analyzer_version',
      width: 120,
      render: (value: string | null) => (value ? <Tag>{value}</Tag> : '—'),
    },
    {
      title: '',
      key: 'actions',
      width: 100,
      render: (_, row) => (
        <Space size={4}>
          {(row.status === 'done' || row.status === 'failed') && (
            <Popconfirm
              title="Запустить обработку заново?"
              okText="Да"
              cancelText="Нет"
              onConfirm={() => handleRetry(row.id)}
            >
              <Tooltip title="Пересчитать">
                <Button type="text" icon={<ReloadOutlined />} />
              </Tooltip>
            </Popconfirm>
          )}
          {isSupervisor && (
            <Popconfirm
              title="Удалить звонок?"
              description="Запись и результаты анализа будут удалены."
              okText="Удалить"
              okButtonProps={{ danger: true }}
              cancelText="Отмена"
              onConfirm={() => handleDelete(row.id)}
            >
              <Tooltip title="Удалить">
                <Button type="text" danger icon={<DeleteOutlined />} />
              </Tooltip>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <Typography.Title level={3} style={{ margin: 0 }}>
          Звонки
        </Typography.Title>
        <Space>
          <Button icon={<ReloadOutlined />} loading={isFetching && !isLoading} onClick={() => refetch()}>
            Обновить
          </Button>
          <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploadOpen(true)}>
            Загрузить звонок
          </Button>
        </Space>
      </div>

      <Card style={{ marginBottom: 16 }}>
        <FiltersBar value={filters} onChange={setFilters} showStatus />
      </Card>

      <Card styles={{ body: { padding: 0 } }}>
        <Table<CallListItem>
          rowKey="id"
          loading={isLoading}
          columns={columns}
          dataSource={data ?? []}
          pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }}
          scroll={{ x: 1100 }}
          locale={{ emptyText: 'Звонков пока нет. Загрузите первую запись.' }}
        />
      </Card>

      <UploadCallModal open={uploadOpen} onClose={() => setUploadOpen(false)} />
    </div>
  );
}
