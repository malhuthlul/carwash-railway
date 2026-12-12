import { useState } from 'react';
import { Routes, Route, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { Layout, Menu, Button, Typography, Space, Tag } from 'antd';
import {
  DashboardOutlined, ShoppingCartOutlined, TeamOutlined, AppstoreOutlined, IdcardOutlined,
  WhatsAppOutlined, SettingOutlined, LogoutOutlined, DesktopOutlined, TrophyOutlined,
} from '@ant-design/icons';
import { useSession } from '../App.jsx';
import { useI18n } from '../i18n.jsx';
import LangSwitch from '../LangSwitch.jsx';
import Dashboard from './Dashboard.jsx';
import Performance from './Performance.jsx';
import Sales from './Sales.jsx';
import Customers from './Customers.jsx';
import Services from './Services.jsx';
import Staff from './Staff.jsx';
import Messages from './Messages.jsx';
import Settings from './Settings.jsx';

const ITEMS = [
  { key: '/owner', icon: <DashboardOutlined />, label: 'Dashboard' },
  { key: '/owner/performance', icon: <TrophyOutlined />, label: 'Staff performance' },
  { key: '/owner/sales', icon: <ShoppingCartOutlined />, label: 'Sales' },
  { key: '/owner/customers', icon: <TeamOutlined />, label: 'Customers' },
  { key: '/owner/services', icon: <AppstoreOutlined />, label: 'Services' },
  { key: '/owner/staff', icon: <IdcardOutlined />, label: 'Staff' },
  { key: '/owner/whatsapp', icon: <WhatsAppOutlined />, label: 'WhatsApp' },
  { key: '/owner/settings', icon: <SettingOutlined />, label: 'Settings' },
];

export default function OwnerLayout() {
  const { me, logout } = useSession();
  const { t } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const items = ITEMS.map((i) => ({ ...i, label: t(i.label) }));
  const current = pathname.replace(/\/$/, '');

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Sider theme="light" collapsible collapsed={collapsed} onCollapse={setCollapsed} breakpoint="lg"
        style={{ borderInlineEnd: '1px solid #f0f0f0' }}>
        <div style={{ padding: collapsed ? '20px 8px' : 20, fontWeight: 700, fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden' }}>
          {collapsed ? '🚗' : `🚗 ${me.settings.business_name}`}
        </div>
        <Menu mode="inline" selectedKeys={[current]} items={items} onClick={(e) => navigate(e.key)} style={{ border: 0 }} />
      </Layout.Sider>
      <Layout>
        <Layout.Header style={{ background: '#fff', paddingInline: 24, display: 'flex', alignItems: 'center', borderBottom: '1px solid #f0f0f0', gap: 12 }}>
          <Typography.Title level={4} style={{ margin: 0 }}>{items.find((i) => i.key === current)?.label}</Typography.Title>
          <div style={{ flex: 1 }} />
          <Space>
            {!me.whatsapp && <Tag color="orange">{t('WhatsApp: test mode')}</Tag>}
            <LangSwitch />
            <Button type="primary" icon={<DesktopOutlined />} onClick={() => navigate('/cashier')}>{t('Open cashier')}</Button>
            <Button icon={<LogoutOutlined className="flip-rtl" />} onClick={logout}>{me.name}</Button>
          </Space>
        </Layout.Header>
        <Layout.Content style={{ padding: 24 }}>
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="performance" element={<Performance />} />
            <Route path="sales" element={<Sales />} />
            <Route path="customers" element={<Customers />} />
            <Route path="services" element={<Services />} />
            <Route path="staff" element={<Staff />} />
            <Route path="whatsapp" element={<Messages />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/owner" replace />} />
          </Routes>
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
