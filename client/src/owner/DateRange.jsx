import { DatePicker } from 'antd';
import dayjs from 'dayjs';
import { useI18n } from '../i18n.jsx';

export const toQuery = ([a, b]) => `from=${a.format('YYYY-MM-DD')}&to=${b.format('YYYY-MM-DD')}`;

export default function DateRange({ value, onChange }) {
  const { t } = useI18n();
  const presets = [
    { label: t('Today'), value: [dayjs().startOf('day'), dayjs().endOf('day')] },
    { label: t('Yesterday'), value: [dayjs().subtract(1, 'day'), dayjs().subtract(1, 'day')] },
    { label: t('Last 7 days'), value: [dayjs().subtract(6, 'day'), dayjs()] },
    { label: t('Last 30 days'), value: [dayjs().subtract(29, 'day'), dayjs()] },
    { label: t('This month'), value: [dayjs().startOf('month'), dayjs()] },
    { label: t('Last month'), value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
  ];
  return <DatePicker.RangePicker value={value} onChange={(v) => v && onChange(v)} presets={presets} allowClear={false} />;
}
