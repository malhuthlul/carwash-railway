import { useEffect, useState, useCallback } from 'react';
import { Card, Table, Tag, Space, Button, Popconfirm, App, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api, sar } from '../api';
import { useI18n } from '../i18n.jsx';
import DateRange, { toQuery } from './DateRange.jsx';

export default function Sales() {
  const { t, lang } = useI18n();
  const { message } = App.useApp();
  const [range, setRange] = useState([dayjs(), dayjs()]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api(`/api/owner/sales?${toQuery(range)}`).then(setRows).finally(() => setLoading(false));
  }, [range]);
  useEffect(() => { load(); }, [load]);

  const voidSale = async (id) => {
    try { await api(`/api/owner/sales/${id}/void`, { method: 'POST' }); message.success(t('Sale voided')); load(); }
    catch (e) { message.error(e.message); }
  };

  const exportCsv = () => {
    const head = ['id', 'date', 'items', 'workers', 'customer', 'phone', 'plate', 'cashier', 'payment', 'subtotal', 'discount', 'total', 'voided'];
    const lines = rows.map((r) => [r.id, dayjs(r.created_at).locale('en').format('YYYY-MM-DD HH:mm'), r.items, r.workers, r.customer_name, r.phone, r.plate,
      r.staff_name, r.payment_method, r.subtotal, r.discount, r.total, r.voided_at ? 'yes' : '']
      .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    const blob = new Blob(['﻿' + [head.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `sales-${toQuery(range).replace(/[=&]/g, '_')}.csv` });
    a.click();
  };

  const live = rows.filter((r) => !r.voided_at);
  return (
    <Card>
      <Space style={{ marginBottom: 16 }} wrap>
        <DateRange value={range} onChange={setRange} />
        <Button icon={<DownloadOutlined />} onClick={exportCsv} disabled={!rows.length}>{t('Export CSV')}</Button>
        <Typography.Text type="secondary">{t('{n} sales · {amount}', { n: live.length, amount: sar(live.reduce((s, r) => s + r.total, 0)) })}</Typography.Text>
      </Space>
      <Table rowKey="id" loading={loading} dataSource={rows} size="middle" pagination={{ pageSize: 50 }}
        rowClassName={(r) => (r.voided_at ? 'voided-row' : '')}
        columns={[
          { title: '#', dataIndex: 'id', width: 70 },
          { title: t('Time'), dataIndex: 'created_at', render: (v) => dayjs(v).format('D MMM, h:mm A'), width: 140 },
          { title: t('Items'), dataIndex: 'items', render: (v, r) => (lang === 'ar' && r.items_ar) || v },
          { title: t('Workers'), dataIndex: 'workers', render: (v) => v || '—' },
          { title: t('Customer'), render: (_, r) => r.phone ? <>{r.customer_name || '—'}<br /><Typography.Text type="secondary"><span className="ltr">{r.phone}</span></Typography.Text></> : '—' },
          { title: t('Plate'), dataIndex: 'plate' },
          { title: t('Cashier'), dataIndex: 'staff_name' },
          { title: t('Payment'), dataIndex: 'payment_method', render: (v) => <Tag color={v === 'free' ? 'green' : v === 'card' ? 'blue' : 'default'}>{t(v)}</Tag> },
          { title: t('Total'), dataIndex: 'total', align: 'end', render: (v, r) => (
            <>{sar(v)}{r.discount > 0 && <><br /><Typography.Text type="success" style={{ fontSize: 12 }}>{t('reward −{amount}', { amount: sar(r.discount) })}</Typography.Text></>}</>
          ) },
          { title: '', width: 90, render: (_, r) => r.voided_at ? <Tag>{t('voided')}</Tag> : (
            <Popconfirm title={t('Void this sale?')} description={t("It's removed from reports. Any stamp it earned is taken back, and a reward it used becomes usable again.")}
              okText={t('Void')} okButtonProps={{ danger: true }} onConfirm={() => voidSale(r.id)}>
              <Button size="small" danger type="text">{t('Void')}</Button>
            </Popconfirm>
          ) },
        ]} />
      <style>{`.voided-row td { color: #bfbfbf !important; text-decoration: line-through; }`}</style>
    </Card>
  );
}
