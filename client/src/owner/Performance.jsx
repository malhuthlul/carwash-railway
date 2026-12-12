import { useEffect, useState } from 'react';
import { Card, Col, Row, Statistic, Table, Space, Typography, Flex, Empty, Tag, Button, Dropdown, App } from 'antd';
import { TrophyOutlined, DownloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api, sar } from '../api';
import { useI18n } from '../i18n.jsx';
import { downloadCsv } from '../csv.js';
import DateRange, { toQuery } from './DateRange.jsx';

const pct = (x) => Math.round(x * 100);
const r2 = (n) => Math.round(n * 100) / 100;

export default function Performance() {
  const { t, lang } = useI18n();
  const { message } = App.useApp();
  const [range, setRange] = useState([dayjs().subtract(6, 'day'), dayjs()]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api(`/api/owner/performance?${toQuery(range)}`).then(setData).finally(() => setLoading(false));
  }, [range]);

  const rows = data?.workers || [];
  const working = rows.filter((w) => w.cars > 0);
  const top = working[0];
  const totalCommission = rows.reduce((s, w) => s + w.commission, 0);
  const distinctCars = Math.round(working.reduce((s, w) => s + w.car_share, 0)); // a shared car counts once
  const maxHour = Math.max(1, ...(data?.byHour || []).map((h) => h.cars));
  const period = `${range[0].format('YYYY-MM-DD')}_to_${range[1].format('YYYY-MM-DD')}`;

  const exportSummary = () => {
    downloadCsv(`commission-summary_${period}.csv`,
      ['Worker', 'From', 'To', 'Cars', 'Days worked', 'Revenue credited (SAR)', 'Commission (SAR)'],
      [
        ...working.map((w) => [w.name, data.from, data.to, w.cars, w.days, w.revenue.toFixed(2), w.commission.toFixed(2)]),
        ['TOTAL (each car counted once)', data.from, data.to, distinctCars, '',
          r2(working.reduce((s, w) => s + w.revenue, 0)).toFixed(2), r2(totalCommission).toFixed(2)],
      ]);
  };

  const exportDetail = async () => {
    try {
      const lines = await api(`/api/owner/performance/lines?${toQuery(range)}`);
      downloadCsv(`commission-detail_${period}.csv`,
        ['Worker', 'Date', 'Time', 'Sale #', 'Services', 'Plate', 'Workers on car', 'Sale total (SAR)', 'Revenue share (SAR)', 'Commission (SAR)'],
        lines.map((l) => [l.worker, l.day, l.time, l.sale_id, l.items, l.plate, l.workers, Number(l.total).toFixed(2), l.revenue.toFixed(2), l.commission.toFixed(2)]));
    } catch (e) { message.error(e.message); }
  };

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <Flex wrap gap={12} justify="space-between">
        <DateRange value={range} onChange={setRange} />
        <Dropdown disabled={!working.length} menu={{ items: [
          { key: 's', label: t('Commission summary (one row per worker)'), onClick: exportSummary },
          { key: 'd', label: t('Detailed (one row per car)'), onClick: exportDetail },
        ] }}>
          <Button type="primary" icon={<DownloadOutlined />}>{t('Export CSV')}</Button>
        </Dropdown>
      </Flex>

      <Row gutter={[16, 16]}>
        <Col xs={24} md={8}>
          <Card loading={loading}>
            <Statistic title={t('Top performer')} value={top ? top.name : '—'} prefix={<TrophyOutlined style={{ color: '#faad14' }} />} />
            {top && <Typography.Text type="secondary">{sar(top.revenue)} · {top.cars} {t('Cars')}</Typography.Text>}
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card loading={loading}>
            <Statistic title={t('Total commission')} value={sar(totalCommission)} />
            <Typography.Text type="secondary">
              {data?.commission_split === 'full' ? t('Each worker gets the full commission') : t('Split between workers on the car')}
            </Typography.Text>
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card loading={loading}>
            <Statistic title={t('Cars washed')} value={distinctCars} />
            <Typography.Text type="secondary">{t('{n} workers active', { n: working.length })}</Typography.Text>
          </Card>
        </Col>
      </Row>

      <Card loading={loading}>
        {rows.length === 0 ? <Empty description={t('No worker data for these dates')} /> : (
          <Table rowKey="id" dataSource={rows} pagination={false} scroll={{ x: 800 }}
            summary={() => working.length > 1 && (
              <Table.Summary.Row style={{ fontWeight: 600 }}>
                <Table.Summary.Cell index={0}>{t('Total')}</Table.Summary.Cell>
                <Table.Summary.Cell index={1} align="end">{distinctCars}</Table.Summary.Cell>
                <Table.Summary.Cell index={2} align="end">{sar(working.reduce((s, w) => s + w.revenue, 0))}</Table.Summary.Cell>
                <Table.Summary.Cell index={3} align="end">{sar(totalCommission)}</Table.Summary.Cell>
                <Table.Summary.Cell index={4} colSpan={4} />
              </Table.Summary.Row>
            )}
            columns={[
              { title: t('Worker'), dataIndex: 'name', render: (v, r) => <>{v} {!r.active && <Tag>{t('Disabled')}</Tag>}</> },
              { title: t('Cars'), dataIndex: 'cars', align: 'end', sorter: (a, b) => a.cars - b.cars },
              { title: t('Revenue credited'), dataIndex: 'revenue', align: 'end', render: sar, sorter: (a, b) => a.revenue - b.revenue, defaultSortOrder: 'descend' },
              { title: t('Commission'), dataIndex: 'commission', align: 'end', render: (v) => <b>{sar(v)}</b>, sorter: (a, b) => a.commission - b.commission },
              { title: t('Avg per car'), align: 'end', render: (_, r) => (r.car_share ? sar(r.revenue / r.car_share) : '—') },
              { title: t('Days worked'), dataIndex: 'days', align: 'end' },
              { title: t('Cars / day'), dataIndex: 'cars_per_day', align: 'end', render: (v) => v.toFixed(1), sorter: (a, b) => a.cars_per_day - b.cars_per_day },
              { title: t('Member cars'), align: 'end', render: (_, r) => (r.cars ? `${pct(r.member_cars / r.cars)}%` : '—') },
            ]} />
        )}
        <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0, fontSize: 12 }}>
          {t('When several workers wash one car, its revenue is split equally between them. Commission per car is set on each service.')}
        </Typography.Paragraph>
      </Card>

      <Card title={t('Busiest hours')} loading={loading}>
        <Flex align="end" gap={6} style={{ height: 160, direction: lang === 'ar' ? 'rtl' : 'ltr' }}>
          {Array.from({ length: 24 }).map((_, h) => {
            const c = data?.byHour.find((x) => x.hour === h)?.cars || 0;
            return (
              <Flex key={h} vertical align="center" justify="end" style={{ flex: 1, height: '100%' }}>
                <Typography.Text type="secondary" style={{ fontSize: 11 }}>{c || ''}</Typography.Text>
                <div title={`${h}:00 · ${c}`} style={{ width: '100%', height: `${(c / maxHour) * 120}px`, background: '#1668dc', borderRadius: 3, minHeight: c ? 3 : 0 }} />
                <Typography.Text type="secondary" style={{ fontSize: 10 }}>{h % 3 === 0 ? h : ''}</Typography.Text>
              </Flex>
            );
          })}
        </Flex>
      </Card>
    </Space>
  );
}
