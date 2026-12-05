import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Alert, Button, Card, Form, Input, Tabs, Typography } from 'antd';
import { LockOutlined, MailOutlined, SoundOutlined, UserOutlined } from '@ant-design/icons';
import axios from 'axios';
import { useAuth } from '../auth/AuthContext';
import type { RegisterPayload } from '../api/types';
import { getErrorMessage } from '../utils/errors';

const { Title, Text } = Typography;

export default function LoginPage() {
  const { user, login, register } = useAuth();
  const location = useLocation();
  const [tab, setTab] = useState('login');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? '/';
  if (user) return <Navigate to={from} replace />;

  const handleLogin = async (values: { username: string; password: string }) => {
    setSubmitting(true);
    setError(null);
    try {
      await login(values.username, values.password);
    } catch (e) {
      setError(
        axios.isAxiosError(e) && e.response?.status === 401
          ? 'Неверное имя пользователя или пароль'
          : getErrorMessage(e),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (values: RegisterPayload) => {
    setSubmitting(true);
    setError(null);
    try {
      await register(values);
    } catch (e) {
      setError(getErrorMessage(e, 'Не удалось зарегистрироваться'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <Card className="login-card" bordered={false}>
        <div className="login-brand">
          <SoundOutlined />
          <Title level={3} style={{ margin: 0 }}>
            Анализ консультаций
          </Title>
          <Text type="secondary">Оценка качества консультаций приёмной комиссии</Text>
        </div>

        <Tabs
          activeKey={tab}
          centered
          onChange={(key) => {
            setTab(key);
            setError(null);
          }}
          items={[
            {
              key: 'login',
              label: 'Вход',
              children: (
                <Form layout="vertical" onFinish={handleLogin} requiredMark={false}>
                  <Form.Item name="username" label="Имя пользователя" rules={[{ required: true, message: 'Введите имя пользователя' }]}>
                    <Input prefix={<UserOutlined />} size="large" autoFocus autoComplete="username" />
                  </Form.Item>
                  <Form.Item name="password" label="Пароль" rules={[{ required: true, message: 'Введите пароль' }]}>
                    <Input.Password prefix={<LockOutlined />} size="large" autoComplete="current-password" />
                  </Form.Item>
                  {error && tab === 'login' && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
                  <Button type="primary" htmlType="submit" size="large" block loading={submitting}>
                    Войти
                  </Button>
                </Form>
              ),
            },
            {
              key: 'register',
              label: 'Регистрация',
              children: (
                <Form layout="vertical" onFinish={handleRegister} requiredMark={false}>
                  <Form.Item name="username" label="Имя пользователя" rules={[{ required: true, message: 'Придумайте имя пользователя' }]}>
                    <Input prefix={<UserOutlined />} autoComplete="username" />
                  </Form.Item>
                  <Form.Item name="first_name" label="Имя">
                    <Input />
                  </Form.Item>
                  <Form.Item name="last_name" label="Фамилия">
                    <Input />
                  </Form.Item>
                  <Form.Item name="email" label="Email" rules={[{ type: 'email', message: 'Некорректный email' }]}>
                    <Input prefix={<MailOutlined />} autoComplete="email" />
                  </Form.Item>
                  <Form.Item name="password" label="Пароль" rules={[{ required: true, message: 'Придумайте пароль' }]}>
                    <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
                  </Form.Item>
                  <Form.Item
                    name="confirm_password"
                    label="Повторите пароль"
                    dependencies={['password']}
                    rules={[
                      { required: true, message: 'Повторите пароль' },
                      ({ getFieldValue }) => ({
                        validator(_, value) {
                          return !value || getFieldValue('password') === value
                            ? Promise.resolve()
                            : Promise.reject(new Error('Пароли не совпадают'));
                        },
                      }),
                    ]}
                  >
                    <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
                  </Form.Item>
                  {error && tab === 'register' && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
                  <Button type="primary" htmlType="submit" block loading={submitting}>
                    Создать аккаунт
                  </Button>
                </Form>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
