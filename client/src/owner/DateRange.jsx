import { useState } from 'react';
import dayjs from 'dayjs';
import { CalendarDays } from 'lucide-react';
import { useI18n } from '@/i18n.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';

export const toQuery = ([a, b]) => `from=${a.format('YYYY-MM-DD')}&to=${b.format('YYYY-MM-DD')}`;

const PRESETS = {
  today: () => [dayjs(), dayjs()],
  yesterday: () => [dayjs().subtract(1, 'day'), dayjs().subtract(1, 'day')],
  '7d': () => [dayjs().subtract(6, 'day'), dayjs()],
  '30d': () => [dayjs().subtract(29, 'day'), dayjs()],
  month: () => [dayjs().startOf('month'), dayjs()],
  lastmonth: () => [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')],
};
const LABELS = { today: 'Today', yesterday: 'Yesterday', '7d': 'Last 7 days', '30d': 'Last 30 days', month: 'This month', lastmonth: 'Last month', custom: 'Custom' };

export function useRange(initial = '7d') {
  const [preset, setPreset] = useState(initial);
  const [range, setRange] = useState(PRESETS[initial]());
  return { preset, range, setPreset, setRange };
}

export default function DateRange({ state }) {
  const { t } = useI18n();
  const { preset, range, setPreset, setRange } = state;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={preset} onValueChange={(v) => { setPreset(v); if (PRESETS[v]) setRange(PRESETS[v]()); }}>
        <SelectTrigger className="min-w-40"><CalendarDays className="size-4 text-muted-foreground" /><SelectValue /></SelectTrigger>
        <SelectContent>
          {Object.keys(LABELS).map((k) => <SelectItem key={k} value={k}>{t(LABELS[k])}</SelectItem>)}
        </SelectContent>
      </Select>
      {preset === 'custom' && (
        <div className="flex items-center gap-2" dir="ltr">
          <Input type="date" className="w-40" value={range[0].format('YYYY-MM-DD')} max={range[1].format('YYYY-MM-DD')}
            onChange={(e) => e.target.value && setRange([dayjs(e.target.value), range[1]])} />
          <span className="text-muted-foreground">–</span>
          <Input type="date" className="w-40" value={range[1].format('YYYY-MM-DD')} min={range[0].format('YYYY-MM-DD')}
            onChange={(e) => e.target.value && setRange([range[0], dayjs(e.target.value)])} />
        </div>
      )}
      {preset !== 'custom' && (
        <span className="num text-sm text-muted-foreground">
          {range[0].isSame(range[1], 'day') ? range[0].format('D MMM YYYY') : `${range[0].format('D MMM')} – ${range[1].format('D MMM YYYY')}`}
        </span>
      )}
    </div>
  );
}
