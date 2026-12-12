import { useEffect, useState } from 'react';
import { Card, Table, Tag, Typography, Button } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api } from '../api';
import { useI18n } from '../i18n.jsx';

export default function Messages() {
  const { t } = useI18n();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const load = () => { setLoading(true); api('/api/owner/messages').then(setRows).finally(() => setLoading(false)); };
  useEffect(() => { load(); }, []);

  return (
    <Card title={t('WhatsApp log (latest 300)')} extra={<Button icon={<ReloadOutlined />} onClick={load}>{t('Refresh')}</Button>}>
      <Table rowKey="id" loading={loading} dataSource={rows} pagination={{ pageSize: 50 }} columns={[
        { title: t('Time'), dataIndex: 'created_at', width: 150, render: (v) => dayjs(v).format('D MMM, h:mm A') },
        { title: '', dataIndex: 'direction', width: 90, render: (v) => v === 'in' ? <Tag color="green">{t('received')}</Tag> : <Tag color="blue">{t('sent')}</Tag> },
        { title: t('Customer'), render: (_, r) => <>{r.name || '—'}<br /><Typography.Text type="secondary"><span className="ltr">{r.phone}</span></Typography.Text></> },
        { title: t('Message'), dataIndex: 'body', render: (v) => <span style={{ whiteSpace: 'pre-wrap', unicodeBidi: 'plaintext' }}>{v}</span> },
        { title: t('Status'), dataIndex: 'status', render: (v, r) => v === 'failed' ? <Tag color="red" title={r.error}>{t('failed')}</Tag> : v === 'simulated' ? <Tag color="orange">{t('test mode')}</Tag> : <Tag>{t(v)}</Tag> },
      ]} />
    </Card>
  );
}
