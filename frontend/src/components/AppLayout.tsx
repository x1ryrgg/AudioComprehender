import { Avatar, Dropdown, Layout, Menu, Space, Tag, type MenuProps } from 'antd';
import { DashboardOutlined, LogoutOutlined, PhoneOutlined, SoundOutlined, UserOutlined } from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { colors } from '../theme';

const { Sider, Header, Content } = Layout;

const MENU_ITEMS: MenuProps['items'] = [
  { key: '/', icon: <DashboardOutlined />, label: 'Аналитика' },
  { key: '/calls', icon: <PhoneOutlined />, label: 'Звонки' },
];

export default function AppLayout() {
  const { user, isSupervisor, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const selectedKey = location.pathname.startsWith('/calls') ? '/calls' : location.pathname === '/' ? '/' : '';
  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.username || '';

  const userMenu: MenuProps = {
    items: [
      { key: 'profile', icon: <UserOutlined />, label: 'Профиль', onClick: () => navigate('/profile') },
      { type: 'divider' },
      {
        key: 'logout',
        icon: <LogoutOutlined />,
        label: 'Выйти',
        onClick: () => {
          logout();
          navigate('/login');
        },
      },
    ],
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider breakpoint="lg" collapsedWidth={0} width={240}>
        <div className="logo">
          <SoundOutlined />
          <span>Анализ консультаций</span>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={selectedKey ? [selectedKey] : []}
          items={MENU_ITEMS}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header className="app-header">
          <Dropdown menu={userMenu} trigger={['click']}>
            <Space style={{ cursor: 'pointer' }}>
              <Avatar style={{ background: colors.primary }}>{displayName.charAt(0).toUpperCase()}</Avatar>
              <span>{displayName}</span>
              <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                {isSupervisor ? 'Руководитель' : user?.department?.name ?? 'Отдел не назначен'}
              </Tag>
            </Space>
          </Dropdown>
        </Header>
        <Content className="app-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
