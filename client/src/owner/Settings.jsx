import { useEffect, useState } from 'react';
import { Card, Form, Input, InputNumber, Button, App, Row, Col, QRCode, Typography, Alert, Space, Radio } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { api } from '../api';
import { useI18n } from '../i18n.jsx';
import { useSession } from '../App.jsx';

export default function Settings() {
  const { t } = useI18n();
  const { message } = App.useApp();
  const { refresh } = useSession();
  const [s, setS] = useState(null);
  const [form] = Form.useForm();

  useEffect(() => { api('/api/owner/settings').then((v) => { setS(v); form.setFieldsValue(v); }); }, [form]);

  const save = async () => {
    const v = await form.validateFields();
    await api('/api/owner/settings', { method: 'PUT', body: v });
    message.success(t('Settings saved'));
    refresh();
  };

  const link = s?.whatsapp_number ? `https://wa.me/${s.whatsapp_number}?text=${encodeURIComponent(s.checkin_text)}` : null;

  const downloadQr = () => {
    const canvas = document.querySelector('#checkin-qr canvas');
    if (!canvas) return;
    const a = Object.assign(document.createElement('a'), { href: canvas.toDataURL(), download: 'whatsapp-checkin-qr.png' });
    a.click();
  };

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={12}>
        <Card title={t('Business & loyalty')} loading={!s}>
          <Form form={form} layout="vertical" onFinish={save}>
            <Form.Item name="business_name" label={t('Business name')} rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="stamps_required" label={t('Washes to earn a reward')} extra={t('e.g. 6 means the 7th visit can be free.')}>
              <InputNumber min={2} max={20} />
            </Form.Item>
            <Form.Item name="reward_name" label={t('Reward name')} rules={[{ required: true }]}><Input placeholder="Free exterior wash" /></Form.Item>
            <Form.Item name="reward_value" label={t('Reward value (SAR)')} extra={t('The most a reward takes off a bill. Set it to your cheapest wash price.')}>
              <InputNumber min={0} step={5} />
            </Form.Item>
            <Form.Item name="commission_split" label={t('When 2 or more workers wash one car')}>
              <Radio.Group options={[
                { value: 'split', label: t('Split the commission between them') },
                { value: 'full', label: t('Each worker gets the full commission') },
              ]} />
            </Form.Item>
            <Button type="primary" htmlType="submit">{t('Save')}</Button>
          </Form>
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card title={t('WhatsApp check-in QR')} loading={!s}>
          {s && !s.whatsapp_enabled && (
            <Alert type="warning" showIcon style={{ marginBottom: 16 }}
              title={t("Twilio isn't connected")}
              description={t('Messages are saved in the WhatsApp log but not sent. Add the Twilio variables in Railway to go live.')} />
          )}
          {link ? (
            <Space orientation="vertical" align="center" style={{ width: '100%' }}>
              <div id="checkin-qr"><QRCode value={link} size={220} /></div>
              <Typography.Text type="secondary" style={{ textAlign: 'center' }}>
                {t('Print this at the counter. Customers scan it, press send, and they show up on the cashier screen.')}
              </Typography.Text>
              <Typography.Text copyable code dir="ltr">{link}</Typography.Text>
              <Button icon={<DownloadOutlined />} onClick={downloadQr}>{t('Download QR')}</Button>
            </Space>
          ) : (
            <Typography.Text type="secondary">{t('Set TWILIO_WHATSAPP_FROM to generate the QR code.')}</Typography.Text>
          )}
        </Card>
      </Col>
    </Row>
  );
}
