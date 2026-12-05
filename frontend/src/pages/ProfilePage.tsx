import { useState } from 'react';
import { App as AntApp, Button, Card, Descriptions, Form, Input, Tag, Typography } from 'antd';
import { api } from '../api/client';
import type { User } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { getErrorMessage } from '../utils/errors';

interface FormValues {
  first_name?: string;
  last_name?: string;
  email?: string;
}

export default function ProfilePage() {
  const { user, setUser, isSupervisor } = useAuth();
  const { message } = AntApp.useApp();
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const handleFinish = async (values: FormValues) => {
    setSaving(true);
    try {
      const { data } = await api.patch<User>('/me/', values);
      setUser(data);
      message.success('Профиль сохранён');
    } catch (e) {
      message.error(getErrorMessage(e, 'Не удалось сохранить профиль'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 640 }}>
      <Typography.Title level={3}>Профиль</Typography.Title>
      <Card style={{ marginBottom: 16 }}>
        <Descriptions column={1}>
          <Descriptions.Item label="Имя пользователя">{user.username}</Descriptions.Item>
          <Descriptions.Item label="Роль">
            <Tag color="blue">{isSupervisor ? 'Руководитель' : 'Сотрудник отдела'}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="Отдел">{user.department?.name ?? 'не назначен'}</Descriptions.Item>
        </Descriptions>
      </Card>
      <Card title="Личные данные">
        <Form
          layout="vertical"
          initialValues={{ first_name: user.first_name, last_name: user.last_name, email: user.email }}
          onFinish={handleFinish}
        >
          <Form.Item name="first_name" label="Имя">
            <Input />
          </Form.Item>
          <Form.Item name="last_name" label="Фамилия">
            <Input />
          </Form.Item>
          <Form.Item name="email" label="Email" rules={[{ type: 'email', message: 'Некорректный email' }]}>
            <Input />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={saving}>
            Сохранить
          </Button>
        </Form>
      </Card>
    </div>
  );
}
