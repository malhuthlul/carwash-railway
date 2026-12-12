import { useEffect, useState } from 'react';
import { Card, Typography, Button, Space, Avatar, App, Flex } from 'antd';
import { UserOutlined, CrownOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useI18n } from '../i18n.jsx';
import LangSwitch from '../LangSwitch.jsx';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];

export default function Login({ onSignedIn }) {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [staff, setStaff] = useState([]);
  const [who, setWho] = useState(null);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api('/api/staff/list').then(setStaff); }, []);

  const submit = async (value) => {
    setBusy(true);
    try {
      await api('/api/login', { method: 'POST', body: { staffId: who.id, pin: value } });
      navigate('/', { replace: true }); // owners land on the dashboard, cashiers on the till
      onSignedIn();
    } catch (e) {
      message.error(e.message);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const press = (k) => {
    if (k === 'clear') return setPin('');
    if (k === 'back') return setPin((p) => p.slice(0, -1));
    const next = (pin + k).slice(0, 8);
    setPin(next);
  };

  // Physical keyboard support too
  useEffect(() => {
    if (!who) return;
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('back');
      else if (e.key === 'Enter' && pin.length >= 4) submit(pin);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <Flex align="center" justify="center" style={{ minHeight: '100vh', background: '#f0f4fa', padding: 16 }}>
      <Card style={{ width: 400, maxWidth: '100%' }} extra={<LangSwitch />}>
        {!who ? (
          <>
            <Typography.Title level={3} style={{ marginTop: 0 }}>{t("Who's working?")}</Typography.Title>
            <Space orientation="vertical" style={{ width: '100%' }} size="middle">
              {staff.map((s) => (
                <Button key={s.id} size="large" block style={{ height: 64, justifyContent: 'flex-start' }} onClick={() => setWho(s)}>
                  <Avatar icon={s.role === 'owner' ? <CrownOutlined /> : <UserOutlined />}
                    style={{ background: s.role === 'owner' ? '#faad14' : '#1668dc' }} />
                  <span style={{ fontSize: 17 }}>{s.name}</span>
                  <Typography.Text type="secondary" style={{ marginInlineStart: 'auto' }}>{t(s.role)}</Typography.Text>
                </Button>
              ))}
            </Space>
          </>
        ) : (
          <>
            <Button type="text" icon={<ArrowLeftOutlined className="flip-rtl" />} onClick={() => { setWho(null); setPin(''); }}>{t('Back')}</Button>
            <Typography.Title level={3} style={{ textAlign: 'center', margin: '8px 0' }}>{who.name}</Typography.Title>
            <Flex justify="center" gap={12} style={{ margin: '16px 0 24px' }}>
              {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
                <div key={i} style={{ width: 16, height: 16, borderRadius: 8, background: i < pin.length ? '#1668dc' : '#d9d9d9' }} />
              ))}
            </Flex>
            <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {KEYS.map((k) => (
                <Button key={k} size="large" style={{ height: 60, fontSize: k.length > 1 ? 14 : 22 }} onClick={() => press(k)}>
                  {k === 'back' ? '⌫' : k === 'clear' ? t('Clear') : k}
                </Button>
              ))}
            </div>
            <Button type="primary" size="large" block style={{ height: 56, marginTop: 16 }}
              disabled={pin.length < 4} loading={busy} onClick={() => submit(pin)}>
              {t('Sign in')}
            </Button>
          </>
        )}
      </Card>
    </Flex>
  );
}
