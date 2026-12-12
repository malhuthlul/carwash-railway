import { useEffect, useState } from 'react';
import { Card, Col, Row, Statistic, Table, Space, Progress, Typography, Flex } from 'antd';
import dayjs from 'dayjs';
import { api, sar } from '../api';
import { useI18n } from '../i18n.jsx';
import DateRange, { toQuery } from './DateRange.jsx';

export default function Dashboard() {
  const { t: tr, lang } = useI18n();
  const sarLabel = lang === 'ar' ? 'ر.س' : 'SAR';
  const [range, setRange] = useState([dayjs().subtract(6, 'day'), dayjs()]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api(`/api/owner/summary?${toQuery(range)}`).then(setData).finally(() => setLoading(false));
  }, [range]);

  const t = data?.totals || {};
  // Fill gaps so days without sales still show
  const days = [];
  for (let d = range[0].startOf('day'); !d.isAfter(range[1], 'day'); d = d.add(1, 'day')) {
    const key = d.format('YYYY-MM-DD');
    const row = data?.daily.find((x) => x.day === key);
    days.push({ day: key, revenue: row?.revenue || 0, sales: row?.sales || 0 });
  }
  const maxRev = Math.max(1, ...days.map((d) => d.revenue));
  const memberShare = t.sales ? Math.round((t.member_sales / t.sales) * 100) : 0;

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <DateRange value={range} onChange={setRange} />

      <Row gutter={[16, 16]}>
        <Col xs={12} lg={6}><Card loading={loading}><Statistic title={tr('Revenue')} value={t.revenue} precision={2} suffix={sarLabel} /></Card></Col>
        <Col xs={12} lg={6}><Card loading={loading}><Statistic title={tr('Cars washed')} value={t.sales} /></Card></Col>
        <Col xs={12} lg={6}><Card loading={loading}><Statistic title={tr('Average ticket')} value={t.avg_ticket} precision={2} suffix={sarLabel} /></Card></Col>
        <Col xs={12} lg={6}><Card loading={loading}><Statistic title={tr('Rewards redeemed')} value={t.redeemed} suffix={<Typography.Text type="secondary" style={{ fontSize: 14 }}>{tr('/ {n} issued', { n: t.issued })}</Typography.Text>} /></Card></Col>
        <Col xs={12} lg={6}><Card loading={loading}><Statistic title={tr('New members')} value={t.new_customers} /></Card></Col>
        <Col xs={12} lg={6}><Card loading={loading}><Statistic title={tr('Total members')} value={t.members} /></Card></Col>
        <Col xs={24} lg={12}>
          <Card loading={loading}>
            <Typography.Text type="secondary">{tr('Sales with a loyalty member attached')}</Typography.Text>
            <Progress percent={memberShare} strokeColor="#25D366" style={{ marginTop: 8 }} />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>{tr('Higher is better: every member sale is a WhatsApp contact you own.')}</Typography.Text>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card title={tr('Revenue by day')} loading={loading}>
            <Space orientation="vertical" style={{ width: '100%' }} size={6}>
              {days.map((d) => (
                <Flex key={d.day} align="center" gap={12}>
                  <span style={{ width: 120, color: '#8c8c8c', whiteSpace: 'nowrap' }}>{dayjs(d.day).format('ddd D MMM')}</span>
                  <div style={{ flex: 1, background: '#f5f5f5', borderRadius: 4, height: 22 }}>
                    <div style={{ width: `${(d.revenue / maxRev) * 100}%`, background: '#1668dc', height: '100%', borderRadius: 4, minWidth: d.revenue ? 2 : 0 }} />
                  </div>
                  <span style={{ width: 150, textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>{sar(d.revenue)} · {d.sales}</span>
                </Flex>
              ))}
            </Space>
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Space orientation="vertical" size={16} style={{ width: '100%' }}>
            <Card title={tr('Services')} size="small" loading={loading}>
              <Table size="small" rowKey="name" pagination={false} dataSource={data?.services} columns={[
                { title: tr('Service'), dataIndex: 'name', render: (v, r) => (lang === 'ar' && r.name_ar) || v },
                { title: tr('Qty'), dataIndex: 'qty', align: 'end' },
                { title: tr('Revenue'), dataIndex: 'revenue', align: 'end', render: sar },
              ]} />
            </Card>
            <Card title={tr('Payment methods')} size="small" loading={loading}>
              <Table size="small" rowKey="payment_method" pagination={false} dataSource={data?.payments} columns={[
                { title: tr('Method'), dataIndex: 'payment_method', render: (v) => tr(v[0].toUpperCase() + v.slice(1)) },
                { title: tr('Sales'), dataIndex: 'sales', align: 'end' },
                { title: tr('Revenue'), dataIndex: 'revenue', align: 'end', render: sar },
              ]} />
            </Card>
            <Card title={tr('By cashier')} size="small" loading={loading}>
              <Table size="small" rowKey="name" pagination={false} dataSource={data?.staff} columns={[
                { title: tr('Staff'), dataIndex: 'name' },
                { title: tr('Sales'), dataIndex: 'sales', align: 'end' },
                { title: tr('Revenue'), dataIndex: 'revenue', align: 'end', render: sar },
              ]} />
            </Card>
          </Space>
        </Col>
      </Row>
    </Space>
  );
}
