import { useState } from 'react';
import { Alert, App as AntApp, DatePicker, Form, Modal, Select, Typography, Upload, type UploadFile } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { useAuth } from '../auth/AuthContext';
import { useDepartments, useUploadCall } from '../api/hooks';
import { getErrorMessage } from '../utils/errors';

const ALLOWED_EXTENSIONS = ['.wav', '.mp3', '.m4a', '.ogg', '.flac'];
const MAX_SIZE_MB = 100;

interface Props {
  open: boolean;
  onClose: () => void;
}

interface FormValues {
  department?: number;
  called_at?: Dayjs;
}

export default function UploadCallModal({ open, onClose }: Props) {
  const { user, isSupervisor } = useAuth();
  const { message } = AntApp.useApp();
  const [form] = Form.useForm<FormValues>();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const { data: departments, isLoading: departmentsLoading } = useDepartments(isSupervisor && open);
  const upload = useUploadCall();

  const handleClose = () => {
    form.resetFields();
    setFile(null);
    setFileError(null);
    onClose();
  };

  const handleBeforeUpload = (candidate: File) => {
    const lower = candidate.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setFileError(`Неподдерживаемый формат. Разрешены: ${ALLOWED_EXTENSIONS.join(', ')}`);
      return Upload.LIST_IGNORE;
    }
    if (candidate.size > MAX_SIZE_MB * 1024 * 1024) {
      setFileError(`Файл больше ${MAX_SIZE_MB} МБ`);
      return Upload.LIST_IGNORE;
    }
    setFileError(null);
    setFile(candidate);
    return false; // файл отправляем сами, по кнопке «Загрузить»
  };

  const handleOk = async () => {
    const values = await form.validateFields().catch(() => null);
    if (!values) return;
    if (!file) {
      setFileError('Выберите аудиофайл');
      return;
    }
    upload.mutate(
      { file, department: values.department, called_at: values.called_at?.toISOString() },
      {
        onSuccess: () => {
          message.success('Звонок загружен и поставлен в очередь на обработку');
          handleClose();
        },
        onError: (error) => message.error(getErrorMessage(error, 'Не удалось загрузить звонок')),
      },
    );
  };

  const fileList: UploadFile[] = file ? [{ uid: 'selected-file', name: file.name, status: 'done' }] : [];

  return (
    <Modal
      title="Загрузить звонок"
      open={open}
      okText="Загрузить"
      cancelText="Отмена"
      confirmLoading={upload.isPending}
      onOk={handleOk}
      onCancel={handleClose}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item label="Аудиозапись" required validateStatus={fileError ? 'error' : undefined} help={fileError}>
          <Upload.Dragger
            accept={ALLOWED_EXTENSIONS.join(',')}
            maxCount={1}
            fileList={fileList}
            beforeUpload={handleBeforeUpload}
            onRemove={() => {
              setFile(null);
              return true;
            }}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">Перетащите файл или нажмите, чтобы выбрать</p>
            <p className="ant-upload-hint">WAV, MP3, M4A, OGG, FLAC до {MAX_SIZE_MB} МБ</p>
          </Upload.Dragger>
        </Form.Item>

        {isSupervisor ? (
          <Form.Item name="department" label="Отдел" rules={[{ required: true, message: 'Выберите отдел' }]}>
            <Select
              placeholder="Чей это звонок"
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
                ? `Звонок будет привязан к вашему отделу: ${user.department.name}`
                : 'Вам не назначен отдел. Обратитесь к руководителю'
            }
          />
        )}

        <Form.Item name="called_at" label="Дата и время звонка">
          <DatePicker showTime format="DD.MM.YYYY HH:mm" style={{ width: '100%' }} placeholder="По умолчанию сейчас" />
        </Form.Item>
        <Typography.Text type="secondary">
          Распознавание и оценка занимают несколько минут. Статус звонка обновляется автоматически.
        </Typography.Text>
      </Form>
    </Modal>
  );
}
