import { useEffect, useState } from 'react';
import { Card, Table, Button, Modal, Form, Input, InputNumber, Switch, Tag, App } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { api, sar } from '../api';
import { useI18n } from '../i18n.jsx';

export default function Services() {
  const { t } = useI18n();
  const { message } = App.useApp();
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null); // {} for new
  const [form] = Form.useForm();

  const load = () => api('/api/services?all=1').then(setRows);
  useEffect(() => { load(); }, []);

  const open = (r) => {
    setEditing(r || {});
    form.setFieldsValue(r || { name: '', name_ar: '', price: null, earns_stamp: true, active: true, sort: rows.length + 1, commission: 0 });
  };
  const save = async () => {
    const v = await form.validateFields();
    if (editing.id) await api(`/api/owner/services/${editing.id}`, { method: 'PUT', body: v });
    else await api('/api/owner/services', { method: 'POST', body: v });
    message.success(t('Saved'));
    setEditing(null);
    load();
  };

  return (
    <Card extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => open()}>{t('Add service')}</Button>} title={t('Menu')}>
      <Table rowKey="id" dataSource={rows} pagination={false} onRow={(r) => ({ onClick: () => open(r), style: { cursor: 'pointer' } })} columns={[
        { title: t('Order'), dataIndex: 'sort', width: 70 },
        { title: t('Name'), dataIndex: 'name' },
        { title: t('Arabic'), dataIndex: 'name_ar', render: (v) => <span dir="rtl">{v}</span> },
        { title: t('Commission'), dataIndex: 'commission', render: sar },
        { title: t('Price'), dataIndex: 'price', render: sar },
        { title: t('Earns stamp'), dataIndex: 'earns_stamp', render: (v) => v ? t('Yes') : t('No') },
        { title: t('Status'), dataIndex: 'active', render: (v) => v ? <Tag color="green">{t('On menu')}</Tag> : <Tag>{t('Hidden')}</Tag> },
      ]} />
      <Modal title={editing?.id ? t('Edit service') : t('New service')} open={Boolean(editing)} onCancel={() => setEditing(null)} onOk={save} okText={t('Save')} destroyOnHidden>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label={t('Name')} rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="name_ar" label={t('Arabic name')}><Input dir="rtl" /></Form.Item>
          <Form.Item name="price" label={t('Price (SAR)')} rules={[{ required: true }]}><InputNumber min={0} step={5} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="commission" label={t('Worker commission per car (SAR)')} extra={t('Paid to the worker(s) who washed the car.')}><InputNumber min={0} step={1} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="sort" label={t('Order on cashier screen')}><InputNumber min={0} /></Form.Item>
          <Form.Item name="earns_stamp" label={t('Earns a loyalty stamp')} valuePropName="checked"><Switch /></Form.Item>
          {editing?.id && <Form.Item name="active" label={t('Show on menu')} valuePropName="checked"><Switch /></Form.Item>}
        </Form>
      </Modal>
    </Card>
  );
}
