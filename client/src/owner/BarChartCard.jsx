import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useI18n } from '@/i18n.jsx';

/** Single-series bar chart. One colour (validated --chart-1), recessive grid, hover tooltip, no legend. */
export default function BarChartCard({ data, xKey, yKey, xFormat = (v) => v, yFormat = (v) => v, tooltip, height = 240, xInterval = 'preserveStartEnd' }) {
  const { dir } = useI18n();
  return (
    <div style={{ height }} dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
          <XAxis dataKey={xKey} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            tickFormatter={xFormat} reversed={dir === 'rtl'} interval={xInterval} minTickGap={8} />
          <YAxis tickLine={false} axisLine={false} width={48} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            tickFormatter={yFormat} orientation={dir === 'rtl' ? 'right' : 'left'} allowDecimals={false} />
          <Tooltip cursor={{ fill: 'var(--muted)', radius: 6 }}
            content={({ active, payload }) => active && payload?.length ? (
              <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-lifted" dir={dir}>{tooltip(payload[0].payload)}</div>
            ) : null} />
          <Bar dataKey={yKey} fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={44} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
