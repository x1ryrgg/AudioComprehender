import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import {
  Alert,
  App as AntApp,
  Button,
  DatePicker,
  Form,
  List,
  Modal,
  Progress,
  Select,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from 'antd';
import { DeleteOutlined, InboxOutlined, SyncOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { useAuth } from '../auth/AuthContext';
import { invalidateCalls, uploadCallRequest, useDepartments, type UploadPayload } from '../api/hooks';
import { getErrorMessage } from '../utils/errors';

const ALLOWED_EXTENSIONS = ['.wav', '.mp3', '.m4a', '.ogg', '.flac'];
const MAX_SIZE_MB = 100;
const MAX_FILES = 50; // за один раз
const CONCURRENCY = 2; // сколько файлов отправляется одновременно
const MAX_ATTEMPTS = 5;
const RETRY_DELAY_MS = 12_000;

type ItemStatus = 'ready' | 'uploading' | 'done' | 'error';

interface UploadItem {
  uid: string;
  file: File;
  status: ItemStatus;
  error?: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
}

interface FormValues {
  department?: number;
  called_at?: Dayjs;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Если сервер отвечает 429 (слишком много загрузок подряд), ждём и повторяем
async function uploadWithRetry(payload: UploadPayload) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await uploadCallRequest(payload);
    } catch (error) {
      const limited = axios.isAxiosError(error) && error.response?.status === 429;
      if (!limited || attempt >= MAX_ATTEMPTS) throw error;
      await sleep(RETRY_DELAY_MS);
    }
  }
}

function StatusTag({ item }: { item: UploadItem }) {
  switch (item.status) {
    case 'uploading':
      return (
        <Tag color="processing" icon={<SyncOutlined spin />}>
          Загружается
        </Tag>
      );
    case 'done':
      return <Tag color="success">Загружен</Tag>;
    case 'error':
      return (
        <Tooltip title={item.error}>
          <Tag color="error">Ошибка</Tag>
        </Tooltip>
      );
    default:
      return <Tag>Готов к загрузке</Tag>;
  }
}

export default function UploadCallModal({ open, onClose }: Props) {
  const { user, isSupervisor } = useAuth();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<FormValues>();
  const [items, setItems] = useState<UploadItem[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [running, setRunning] = useState(false);

  const { data: departments, isLoading: departmentsLoading } = useDepartments(isSupervisor && open);

  const pending = items.filter((item) => item.status !== 'done').length;
  const doneCount = items.length - pending;

  const patchItem = (uid: string, changes: Partial<UploadItem>) =>
    setItems((prev) => prev.map((item) => (item.uid === uid ? { ...item, ...changes } : item)));

  const reset = () => {
    form.resetFields();
    setItems([]);
    setRejected([]);
    onClose();
  };

  const handleClose = () => {
    if (!running) reset();
  };

  const handleBeforeUpload = (file: File) => {
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setRejected((prev) => [...prev, `${file.name}: неподдерживаемый формат`]);
      return Upload.LIST_IGNORE;
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setRejected((prev) => [...prev, `${file.name}: больше ${MAX_SIZE_MB} МБ`]);
      return Upload.LIST_IGNORE;
    }
    const uid = `${file.name}-${file.size}-${file.lastModified}`;
    setItems((prev) =>
      prev.some((item) => item.uid === uid) ? prev : [...prev, { uid, file, status: 'ready' as const }].slice(0, MAX_FILES),
    );
    return false; // файлы отправляем сами, по кнопке «Загрузить»
  };

  const handleUpload = async () => {
    const values = await form.validateFields().catch(() => null);
    if (!values) return;
    const queue = items.filter((item) => item.status !== 'done');
    if (queue.length === 0) {
      message.warning('Добавьте хотя бы один аудиофайл');
      return;
    }

    setRejected([]);
    setRunning(true);
    const calledAt = values.called_at?.toISOString();
    let ok = 0;
    let failed = 0;
    let cursor = 0;

    const worker = async () => {
      while (cursor < queue.length) {
        const item = queue[cursor];
        cursor += 1;
        patchItem(item.uid, { status: 'uploading', error: undefined });
        try {
          await uploadWithRetry({ file: item.file, department: values.department, called_at: calledAt });
          patchItem(item.uid, { status: 'done' });
          ok += 1;
        } catch (error) {
          patchItem(item.uid, { status: 'error', error: getErrorMessage(error, 'Не удалось загрузить') });
          failed += 1;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));

    invalidateCalls(queryClient);
    setRunning(false);
    if (failed === 0) {
      message.success(
        ok === 1 ? 'Звонок загружен и поставлен в очередь на обработку' : `Загружено звонков: ${ok}. Они поставлены в очередь на обработку`,
      );
      reset();
    } else {
      message.warning(`Загружено: ${ok}, с ошибкой: ${failed}. Исправьте причину и нажмите «Загрузить» ещё раз для неудачных`);
    }
  };

  return (
    <Modal
      title="Загрузить звонки"
      open={open}
      width={640}
      okText={pending > 1 ? `Загрузить (${pending})` : 'Загрузить'}
      cancelText="Закрыть"
      confirmLoading={running}
      okButtonProps={{ disabled: pending === 0 }}
      cancelButtonProps={{ disabled: running }}
      onOk={handleUpload}
      onCancel={handleClose}
      maskClosable={false}
      closable={!running}
      keyboard={!running}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item label="Аудиозаписи">
          <Upload.Dragger
            multiple
            accept={ALLOWED_EXTENSIONS.join(',')}
            showUploadList={false}
            fileList={[]}
            disabled={running}
            beforeUpload={handleBeforeUpload}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">Перетащите файлы или нажмите, чтобы выбрать</p>
            <p className="ant-upload-hint">
              Можно сразу несколько (до {MAX_FILES}): WAV, MP3, M4A, OGG, FLAC, каждый до {MAX_SIZE_MB} МБ
            </p>
          </Upload.Dragger>
        </Form.Item>

        {rejected.length > 0 && (
          <Alert
            type="warning"
            showIcon
            closable
            onClose={() => setRejected([])}
            style={{ marginBottom: 16 }}
            message="Некоторые файлы не добавлены"
            description={
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {rejected.map((text, index) => (
                  <li key={index}>{text}</li>
                ))}
              </ul>
            }
          />
        )}

        {items.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            {(running || doneCount > 0) && (
              <Progress percent={Math.round((doneCount / items.length) * 100)} size="small" style={{ marginBottom: 4 }} />
            )}
            <List<UploadItem>
              size="small"
              bordered
              style={{ maxHeight: 260, overflowY: 'auto' }}
              dataSource={items}
              renderItem={(item) => (
                <List.Item
                  actions={
                    running || item.status === 'done'
                      ? []
                      : [
                          <Button
                            key="remove"
                            type="text"
                            size="small"
                            icon={<DeleteOutlined />}
                            onClick={() => setItems((prev) => prev.filter((i) => i.uid !== item.uid))}
                          />,
                        ]
                  }
                >
                  <List.Item.Meta
                    title={<span style={{ wordBreak: 'break-all' }}>{item.file.name}</span>}
                    description={`${(item.file.size / 1024 / 1024).toFixed(1)} МБ`}
                  />
                  <StatusTag item={item} />
                </List.Item>
              )}
            />
          </div>
        )}

        {isSupervisor ? (
          <Form.Item name="department" label="Отдел (для всех файлов)" rules={[{ required: true, message: 'Выберите отдел' }]}>
            <Select
              placeholder="Чьи это звонки"
              loading={departmentsLoading}
              options={(departments ?? []).map((d) => ({ value: d.id, label: d.name }))}
              showSearch
              optionFilterProp="label"
            />
          </Form.Item>
        ) : (
          <Alert
            style={{ marginBottom: 16 }}
            showIcon
            type={user?.department ? 'info' : 'warning'}
            message={
              user?.department
                ? `Звонки будут привязаны к вашему отделу: ${user.department.name}`
                : 'Вам не назначен отдел. Обратитесь к руководителю'
            }
          />
        )}

        <Form.Item name="called_at" label="Дата и время звонков (одна для всех файлов)">
          <DatePicker showTime format="DD.MM.YYYY HH:mm" style={{ width: '100%' }} placeholder="По умолчанию время загрузки" />
        </Form.Item>
        <Typography.Text type="secondary">
          Распознавание и оценка занимают несколько минут на каждый звонок, обработка идёт по очереди. Статус звонков
          обновляется автоматически.
        </Typography.Text>
      </Form>
    </Modal>
  );
}
