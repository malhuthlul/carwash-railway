import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Layout, Card, Typography, Button, Input, Space, Flex, Tag, Badge, List, Empty, Segmented, Modal,
  Result, App, Drawer, Table, Checkbox, Tooltip, InputNumber, Divider,
} from 'antd';
import {
  WhatsAppOutlined, LogoutOutlined, DeleteOutlined, GiftOutlined, SearchOutlined, HistoryOutlined,
  DashboardOutlined, CloseOutlined, ReloadOutlined, UserAddOutlined, TeamOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { api, sar } from '../api';
import { useSession } from '../App.jsx';
import { useI18n, svcName } from '../i18n.jsx';
import LangSwitch from '../LangSwitch.jsx';

const { Header, Content } = Layout;
const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const Ltr = ({ children }) => <span className="ltr">{children}</span>;

function loadSticky() {
  try { return JSON.parse(localStorage.getItem('lastWorkers') || '[]'); } catch { return []; }
}

export default function Cashier() {
  const { me, logout } = useSession();
  const { t } = useI18n();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const settings = me.settings;

  const [services, setServices] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [picked, setPicked] = useState(loadSticky); // worker ids, kept between cars
  const [cart, setCart] = useState([]);
  const [phone, setPhone] = useState('');
  const [lookup, setLookup] = useState(null);
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [consent, setConsent] = useState(true);
  const [reward, setReward] = useState(null);
  const [payment, setPayment] = useState('cash');
  const [checkinId, setCheckinId] = useState(null);
  const [checkins, setCheckins] = useState([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const idemKey = useRef(newKey());

  useEffect(() => {
    api('/api/services').then(setServices);
    api('/api/workers').then((w) => {
      setWorkers(w);
      setPicked((p) => p.filter((id) => w.some((x) => x.id === id))); // drop workers who were removed
    });
  }, []);
  useEffect(() => { try { localStorage.setItem('lastWorkers', JSON.stringify(picked)); } catch { /* ignore */ } }, [picked]);

  const loadCheckins = useCallback(() => api('/api/checkins').then(setCheckins).catch(() => {}), []);
  useEffect(() => {
    loadCheckins();
    const id = setInterval(loadCheckins, 5000);
    return () => clearInterval(id);
  }, [loadCheckins]);

  const subtotal = useMemo(() => cart.reduce((s, l) => s + l.service.price * l.qty, 0), [cart]);
  const discount = reward ? Math.min(settings.reward_value, subtotal) : 0;
  const total = subtotal - discount;
  const needWorkers = workers.length > 0 && picked.length === 0;

  const add = (service) =>
    setCart((c) => {
      const found = c.find((l) => l.service.id === service.id);
      return found ? c.map((l) => (l === found ? { ...l, qty: l.qty + 1 } : l)) : [...c, { service, qty: 1 }];
    });

  const toggleWorker = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const doLookup = async (p = phone) => {
    if (!p.trim()) return;
    try {
      const r = await api(`/api/customers/lookup?phone=${encodeURIComponent(p)}`);
      setLookup(r);
      setPhone(r.phone);
      setName(r.customer?.name || '');
    } catch (e) { message.error(e.message); }
  };

  const pickCheckin = (k) => { setCheckinId(k.id); setPhone(k.phone); doLookup(k.phone); };

  const dismissCheckin = async (id) => {
    await api(`/api/checkins/${id}/dismiss`, { method: 'POST' });
    loadCheckins();
  };

  const applyCode = async (code) => {
    try {
      const r = await api(`/api/rewards/${encodeURIComponent(code)}`);
      if (r.status !== 'open') return message.error(t('This code was already used'));
      setReward(r);
      if (!lookup?.customer) { setPhone(r.phone); doLookup(r.phone); }
      setCodeOpen(false);
      message.success(t('Reward applied'));
    } catch (e) { message.error(e.message); }
  };

  const reset = () => {
    setCart([]); setPhone(''); setLookup(null); setName(''); setPlate(''); setReward(null);
    setPayment('cash'); setCheckinId(null); setConsent(true); idemKey.current = newKey();
  };

  const charge = async () => {
    if (needWorkers) return message.warning(t('Choose who washed the car'));
    setBusy(true);
    try {
      const r = await api('/api/sales', {
        method: 'POST',
        body: {
          items: cart.map((l) => ({ service_id: l.service.id, qty: l.qty })),
          phone: phone || undefined, name: name || undefined, plate: plate || undefined,
          payment_method: payment, reward_code: reward?.code, checkin_id: checkinId,
          consent, idempotency_key: idemKey.current, workers: picked,
        },
      });
      setDone(r);
      reset();
      loadCheckins();
    } catch (e) {
      message.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const customer = lookup?.customer;
  const need = settings.stamps_required;

  const doneText = () => {
    if (!done.customer) return t('No customer attached');
    if (done.newReward) {
      return done.whatsappSent && me.whatsapp
        ? t('Card complete. Reward code {code} was sent on WhatsApp.', { code: done.newReward.code })
        : t('Card complete. Reward code {code}. Tell the customer.', { code: done.newReward.code });
    }
    const wa = done.whatsappSent ? ` · ${me.whatsapp ? t('WhatsApp sent') : t('WhatsApp logged (test mode)')}` : '';
    return t('Stamps now {n}/{m}', { n: done.customer.stamps, m: need }) + wa;
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ background: '#fff', display: 'flex', alignItems: 'center', gap: 12, paddingInline: 16, borderBottom: '1px solid #f0f0f0' }}>
        <Typography.Title level={4} style={{ margin: 0, whiteSpace: 'nowrap' }}>{settings.business_name}</Typography.Title>
        <Tag color="blue">{t('Cashier')} · {me.name}</Tag>
        {!me.whatsapp && <Tooltip title={t("Twilio isn't configured. Messages are logged, not sent.")}><Tag color="orange">{t('WhatsApp: test mode')}</Tag></Tooltip>}
        <div style={{ flex: 1 }} />
        <LangSwitch />
        <Button icon={<HistoryOutlined />} onClick={() => setHistoryOpen(true)}>{t('Today')}</Button>
        {me.role === 'owner' && <Button icon={<DashboardOutlined />} onClick={() => navigate('/owner')}>{t('Dashboard')}</Button>}
        <Button icon={<LogoutOutlined className="flip-rtl" />} onClick={logout}>{t('Sign out')}</Button>
      </Header>

      <Content style={{ padding: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 400px', gap: 16, alignItems: 'start' }} className="pos-grid">
          <Space orientation="vertical" size={16} style={{ width: '100%' }}>
            {checkins.length > 0 && (
              <Card size="small" title={<Space><WhatsAppOutlined style={{ color: '#25D366' }} />{t('Checked in on WhatsApp')} <Badge count={checkins.length} color="#25D366" /></Space>}
                extra={<Button size="small" type="text" icon={<ReloadOutlined />} onClick={loadCheckins} />}>
                <Flex wrap gap={8}>
                  {checkins.map((k) => (
                    <Card key={k.id} size="small" hoverable onClick={() => pickCheckin(k)}
                      style={{ minWidth: 200, borderColor: checkinId === k.id ? '#25D366' : undefined, background: checkinId === k.id ? '#f6ffed' : undefined }}>
                      <Flex justify="space-between" align="start">
                        <div>
                          <Typography.Text strong>{k.name || t('Customer')}</Typography.Text><br />
                          <Typography.Text type="secondary"><Ltr>{k.phone}</Ltr></Typography.Text><br />
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>{dayjs(k.created_at).format('h:mm A')} · {t('{n} stamps', { n: `${k.stamps}/${need}` })}</Typography.Text>
                        </div>
                        <Button size="small" type="text" icon={<CloseOutlined />} onClick={(e) => { e.stopPropagation(); dismissCheckin(k.id); }} />
                      </Flex>
                    </Card>
                  ))}
                </Flex>
              </Card>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
              {services.map((s) => {
                const inCart = cart.find((l) => l.service.id === s.id);
                const alt = svcName(s) === s.name ? s.name_ar : s.name;
                return (
                  <Badge.Ribbon key={s.id} text={inCart ? `× ${inCart.qty}` : null} color={inCart ? 'blue' : 'transparent'}>
                    <Card hoverable onClick={() => add(s)} style={{ height: 130, userSelect: 'none', borderColor: inCart ? '#1668dc' : undefined }}
                      styles={{ body: { height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' } }}>
                      <div>
                        <Typography.Text strong style={{ fontSize: 17 }}>{svcName(s)}</Typography.Text><br />
                        {alt && <Typography.Text type="secondary">{alt}</Typography.Text>}
                      </div>
                      <Typography.Text style={{ fontSize: 18, color: '#1668dc', fontWeight: 600 }}>{sar(s.price)}</Typography.Text>
                    </Card>
                  </Badge.Ribbon>
                );
              })}
            </div>

            <Card size="small" title={<Space><TeamOutlined />{t('Who washed it?')}</Space>}
              extra={<Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('Stays selected for the next car.')}</Typography.Text>}
              style={{ borderColor: needWorkers && cart.length ? '#faad14' : undefined }}>
              {workers.length === 0 ? (
                <Typography.Text type="secondary">{t('No workers yet. Add them under Staff.')}</Typography.Text>
              ) : (
                <Flex wrap gap={8}>
                  {workers.map((w) => {
                    const on = picked.includes(w.id);
                    return (
                      <Button key={w.id} size="large" type={on ? 'primary' : 'default'} onClick={() => toggleWorker(w.id)}
                        style={{ minWidth: 110, height: 52 }}>
                        {on ? '✓ ' : ''}{w.name}
                      </Button>
                    );
                  })}
                </Flex>
              )}
            </Card>
          </Space>

          <Card style={{ position: 'sticky', top: 16 }} styles={{ body: { padding: 16 } }}>
            <Typography.Text type="secondary">{t('Customer (optional)')}</Typography.Text>
            <Space.Compact style={{ width: '100%', marginTop: 4 }}>
              <Input size="large" placeholder="05XXXXXXXX" value={phone} inputMode="tel" allowClear className="ltr-input"
                onChange={(e) => { setPhone(e.target.value); setLookup(null); setReward(null); setCheckinId(null); }}
                onPressEnter={() => doLookup()} prefix={<WhatsAppOutlined style={{ color: '#25D366' }} />} />
              <Button size="large" icon={<SearchOutlined />} onClick={() => doLookup()} />
            </Space.Compact>

            {lookup && (
              <Card size="small" style={{ marginTop: 10, background: '#fafafa' }}>
                {customer ? (
                  <>
                    <Flex justify="space-between">
                      <Typography.Text strong>{customer.name || t('Member')}</Typography.Text>
                      <Typography.Text type="secondary">{t('{n} visits', { n: customer.visits })}</Typography.Text>
                    </Flex>
                    <StampRow stamps={customer.stamps} need={need} />
                    {lookup.rewards.length > 0 && !reward && (
                      <Button type="primary" ghost icon={<GiftOutlined />} block style={{ marginTop: 8 }}
                        onClick={() => setReward({ ...lookup.rewards[0] })}>
                        {t('Use reward: {r}', { r: settings.reward_name })}
                      </Button>
                    )}
                    {!customer.opted_in && (
                      <Checkbox checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 8 }}>
                        {t('Customer agrees to WhatsApp updates')}
                      </Checkbox>
                    )}
                  </>
                ) : (
                  <>
                    <Space><UserAddOutlined /><Typography.Text>{t('New member. Their first stamp comes with this sale.')}</Typography.Text></Space>
                    <Input placeholder={t('Name (optional)')} value={name} onChange={(e) => setName(e.target.value)} style={{ marginTop: 8 }} />
                    <Checkbox checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 8 }}>
                      {t('Customer agrees to WhatsApp updates')}
                    </Checkbox>
                  </>
                )}
              </Card>
            )}

            <Input placeholder={t('Plate number (optional)')} value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} style={{ marginTop: 10 }} />

            <Divider style={{ margin: '14px 0' }} />

            {cart.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('Tap a service to add it')} />
            ) : (
              <List size="small" dataSource={cart} renderItem={(l) => (
                <List.Item style={{ paddingInline: 0 }} actions={[
                  <InputNumber key="q" size="small" min={1} max={20} value={l.qty} style={{ width: 60 }}
                    onChange={(v) => setCart((c) => c.map((x) => (x === l ? { ...x, qty: v || 1 } : x)))} />,
                  <Button key="d" size="small" type="text" danger icon={<DeleteOutlined />}
                    onClick={() => setCart((c) => c.filter((x) => x !== l))} />,
                ]}>
                  <List.Item.Meta title={svcName(l.service)} description={sar(l.service.price * l.qty)} />
                </List.Item>
              )} />
            )}

            <Flex justify="space-between" style={{ marginTop: 8 }}><span>{t('Subtotal')}</span><span>{sar(subtotal)}</span></Flex>
            {reward && (
              <Flex justify="space-between" style={{ color: '#52c41a' }}>
                <span><GiftOutlined /> {settings.reward_name} <Button size="small" type="link" onClick={() => setReward(null)}>{t('remove')}</Button></span>
                <span>−{sar(discount)}</span>
              </Flex>
            )}
            <Flex justify="space-between" style={{ fontSize: 22, fontWeight: 700, margin: '8px 0 12px' }}>
              <span>{t('Total')}</span><span>{sar(total)}</span>
            </Flex>

            {(total > 0 || !cart.length) && (
              <Segmented block size="large" value={payment} onChange={setPayment}
                options={[{ label: t('Cash'), value: 'cash' }, { label: t('Card'), value: 'card' }]} />
            )}
            <Button type="primary" size="large" block style={{ height: 60, fontSize: 18, marginTop: 12 }}
              disabled={!cart.length} loading={busy} onClick={charge}>
              {cart.length && total === 0 ? t('Complete free wash') : t('Charge {amount}', { amount: sar(total) })}
            </Button>
            {needWorkers && cart.length > 0 && (
              <Typography.Text type="warning" style={{ display: 'block', textAlign: 'center', marginTop: 6 }}>{t('Choose who washed the car')}</Typography.Text>
            )}
            <Flex justify="space-between" style={{ marginTop: 8 }}>
              <Button type="link" icon={<GiftOutlined />} onClick={() => setCodeOpen(true)}>{t('Enter reward code')}</Button>
              <Button type="link" danger onClick={reset} disabled={!cart.length && !phone}>{t('Clear')}</Button>
            </Flex>
          </Card>
        </div>
      </Content>

      <RewardCodeModal open={codeOpen} onClose={() => setCodeOpen(false)} onApply={applyCode} />

      <Modal open={Boolean(done)} footer={null} onCancel={() => setDone(null)} centered>
        {done && (
          <Result status="success" title={t('Sale #{id} · {amount}', { id: done.sale.id, amount: sar(done.sale.total) })}
            subTitle={doneText()}
            extra={<Button type="primary" size="large" onClick={() => setDone(null)}>{t('Next customer')}</Button>} />
        )}
      </Modal>

      <TodayDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} />

      <style>{`@media (max-width: 900px) { .pos-grid { grid-template-columns: 1fr !important; } }`}</style>
    </Layout>
  );
}

function StampRow({ stamps, need }) {
  return (
    <Flex gap={6} wrap style={{ marginTop: 8 }}>
      {Array.from({ length: need }).map((_, i) => (
        <div key={i} style={{
          width: 28, height: 28, borderRadius: 14, display: 'grid', placeItems: 'center', fontSize: 14,
          background: i < stamps ? '#1668dc' : '#fff', color: i < stamps ? '#fff' : '#bfbfbf', border: '1px solid #d9d9d9',
        }}>{i < stamps ? '✓' : i + 1}</div>
      ))}
      <div style={{ width: 28, height: 28, borderRadius: 14, display: 'grid', placeItems: 'center', border: '1px dashed #faad14' }}>🎁</div>
    </Flex>
  );
}

function RewardCodeModal({ open, onClose, onApply }) {
  const { t } = useI18n();
  const [code, setCode] = useState('');
  useEffect(() => { if (open) setCode(''); }, [open]);
  return (
    <Modal title={t('Enter reward code')} open={open} onCancel={onClose} okText={t('Apply')} okButtonProps={{ disabled: code.length < 6 }}
      onOk={() => onApply(code)} centered destroyOnHidden>
      <Flex justify="center" style={{ padding: '16px 0' }} dir="ltr">
        <Input.OTP length={6} size="large" value={code} onChange={setCode} formatter={(s) => s.replace(/\D/g, '')} />
      </Flex>
    </Modal>
  );
}

function TodayDrawer({ open, onClose }) {
  const { t, lang } = useI18n();
  const [rows, setRows] = useState([]);
  useEffect(() => { if (open) api('/api/sales/today').then(setRows); }, [open]);
  const live = rows.filter((r) => !r.voided_at);
  return (
    <Drawer title={t("Today's sales")} open={open} onClose={onClose} size={640}>
      <Space size="large" style={{ marginBottom: 12 }} wrap>
        <span>{t('Sales')}: <b>{live.length}</b></span>
        <span>{t('Total')}: <b>{sar(live.reduce((s, r) => s + r.total, 0))}</b></span>
        <span>{t('Cash')}: <b>{sar(live.filter((r) => r.payment_method === 'cash').reduce((s, r) => s + r.total, 0))}</b></span>
      </Space>
      <Table size="small" rowKey="id" dataSource={rows} pagination={false} columns={[
        { title: t('Time'), dataIndex: 'created_at', render: (v) => dayjs(v).format('h:mm A'), width: 80 },
        { title: t('Items'), dataIndex: 'items', render: (v, r) => (lang === 'ar' && r.items_ar) || v },
        { title: t('Workers'), dataIndex: 'workers', render: (v) => v || '—' },
        { title: t('Total'), dataIndex: 'total', render: (v, r) => r.voided_at ? <Tag>{t('void')}</Tag> : <>{sar(v)} <Tag>{t(r.payment_method)}</Tag></> },
      ]} />
    </Drawer>
  );
}
