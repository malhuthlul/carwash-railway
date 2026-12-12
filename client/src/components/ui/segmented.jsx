import { ToggleGroup } from 'radix-ui';
import { cn } from '@/lib/utils';

/** Single-choice pill control (cash/card, EN/عربي). */
function Segmented({ value, onChange, options, className, size = 'default', tone = 'light' }) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v)}
      className={cn('inline-flex rounded-lg p-0.5 shadow-well', tone === 'dark' ? 'bg-white/10' : 'bg-muted', className)}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          className={cn(
            'flex-1 whitespace-nowrap rounded-md font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
            size === 'lg' ? 'h-11 px-5 text-base' : 'h-7 px-3 text-xs',
            tone === 'dark'
              ? 'text-white/60 data-[state=on]:bg-white data-[state=on]:text-ink data-[state=on]:shadow-raised'
              : 'text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-raised'
          )}
        >
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

export { Segmented };
