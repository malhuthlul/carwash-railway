import { useEffect, useState } from 'react';
import { Card, Table, Input, Tag, Modal, Form, InputNumber, App, Typography, Button } from 'antd';
import dayjs from 'dayjs';
import { api, sar } from '../api';
import { useI18n } from '../i18n.jsx';
import { useSession } from '../App.jsx';

export default function Customers() {
  const { t } = useI18n();
  const { me } = useSession();
  const { message } = App.useApp();
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();

  const load = (s = search) => {
    setLoading(true);
    api(`/api/owner/customers?search=${encodeURIComponent(s)}`).then(setRows).finally(() => setLoading(false));
  };
  useEffect(() => { load(''); }, []); // eslint-disable-line

  const save = async () => {
    const v = await form.validateFields();
    await api(`/api/owner/customers/${editing.id}`, { method: 'PUT', body: v });
    message.success(t('Saved'));
    setEditing(null);
    load();
  };

  const need = me.settings.stamps_required;
  return (
    <Card>
      <Input.Search placeholder={t('Search phone or name')} allowClear style={{ maxWidth: 320, marginBottom: 16 }}
        value={search} onChange={(e) => setSearch(e.target.value)} onSearch={(s) => load(s)} />
      <Table rowKey="id" loading={loading} dataSource={rows} pagination={{ pageSize: 50 }} columns={[
        { title: t('Name'), dataIndex: 'name', render: (v) => v || '—' },
        { title: t('Phone'), dataIndex: 'phone', render: (v) => <span className="ltr">{v}</span> },
        { title: t('Stamps'), dataIndex: 'stamps', render: (v, r) => <>{v}/{need} {r.open_rewards > 0 && <Tag color="gold">{t('{n} reward ready', { n: r.open_rewards })}</Tag>}</>, sorter: (a, b) => a.stamps - b.stamps },
        { title: t('Visits'), dataIndex: 'visits', sorter: (a, b) => a.visits - b.visits },
        { title: t('Spent'), dataIndex: 'spent', render: sar, sorter: (a, b) => a.spent - b.spent },
        { title: t('Last visit'), dataIndex: 'last_visit', render: (v) => v ? dayjs(v).format('D MMM YYYY') : '—' },
        { title: t('WhatsApp'), dataIndex: 'opted_in', render: (v) => v ? <Tag color="green">{t('opted in')}</Tag> : <Tag>{t('No')}</Tag> },
        { title: '', render: (_, r) => <Button size="small" type="link" onClick={() => { setEditing(r); form.setFieldsValue({ name: r.name, stamps: r.stamps }); }}>{t('Edit')}</Button> },
      ]} />
      <Modal title={<span className="ltr">{editing?.phone}</span>} open={Boolean(editing)} onCancel={() => setEditing(null)} onOk={save} okText={t('Save')} destroyOnHidden>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label={t('Name')}><Input /></Form.Item>
          <Form.Item name="stamps" label={t('Stamps')} extra={<Typography.Text type="secondary">{t('Use this to fix mistakes, e.g. a wash where the cashier forgot the phone number.')}</Typography.Text>}>
            <InputNumber min={0} max={need - 1} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}
