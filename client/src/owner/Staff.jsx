import { useEffect, useState } from 'react';
import { Card, Table, Button, Modal, Form, Input, Select, Switch, Tag, App } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { api } from '../api';
import { useI18n } from '../i18n.jsx';

export default function Staff() {
  const { t } = useI18n();
  const { message } = App.useApp();
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();
  const role = Form.useWatch('role', form);

  const load = () => api('/api/owner/staff').then(setRows);
  useEffect(() => { load(); }, []);

  const open = (r) => {
    setEditing(r || {});
    form.setFieldsValue(r ? { ...r, pin: '' } : { name: '', role: 'worker', pin: '', active: true });
  };
  const save = async () => {
    const v = await form.validateFields();
    try {
      if (editing.id) await api(`/api/owner/staff/${editing.id}`, { method: 'PUT', body: v });
      else await api('/api/owner/staff', { method: 'POST', body: v });
      message.success(t('Saved'));
      setEditing(null);
      load();
    } catch (e) { message.error(e.message); }
  };

  return (
    <Card title={t('Staff')} extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => open()}>{t('Add staff')}</Button>}>
      <Table rowKey="id" dataSource={rows} pagination={false} onRow={(r) => ({ onClick: () => open(r), style: { cursor: 'pointer' } })} columns={[
        { title: t('Name'), dataIndex: 'name' },
        { title: t('Role'), dataIndex: 'role', render: (v) => <Tag color={v === 'owner' ? 'gold' : v === 'worker' ? 'green' : 'blue'}>{t(v)}</Tag> },
        { title: t('Status'), dataIndex: 'active', render: (v) => v ? <Tag color="green">{t('Active')}</Tag> : <Tag>{t('Disabled')}</Tag> },
      ]} />
      <Modal title={editing?.id ? t('Edit staff') : t('New staff')} open={Boolean(editing)} onCancel={() => setEditing(null)} onOk={save} okText={t('Save')} destroyOnHidden>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label={t('Name')} rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="role" label={t('Role')}><Select options={[{ value: 'worker', label: t('Worker (washer, no sign-in)') }, { value: 'cashier', label: t('Cashier (till only)') }, { value: 'owner', label: t('Owner (till + dashboard)') }]} /></Form.Item>
          {role !== 'worker' && (
            <Form.Item name="pin" label={editing?.id ? t('New PIN (leave empty to keep)') : t('PIN')}
              rules={[{ required: !editing?.id, message: t('PIN required') }, { pattern: /^\d{4,8}$/, message: t('4–8 digits') }]}>
              <Input.Password inputMode="numeric" maxLength={8} />
            </Form.Item>
          )}
          {editing?.id && <Form.Item name="active" label={t('Active')} valuePropName="checked"><Switch /></Form.Item>}
        </Form>
      </Modal>
    </Card>
  );
}
