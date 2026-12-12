import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

const RadioGroup = ({ className, ...props }) => <RadioGroupPrimitive.Root className={cn('grid gap-3', className)} {...props} />;

function RadioGroupItem({ className, ...props }) {
  return (
    <RadioGroupPrimitive.Item
      className={cn('aspect-square size-4 shrink-0 rounded-full border border-input bg-card shadow-well outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 data-[state=checked]:border-primary', className)}
      {...props}
    >
      <RadioGroupPrimitive.Indicator className="flex items-center justify-center">
        <span className="size-2 rounded-full bg-primary" />
      </RadioGroupPrimitive.Indicator>
    </RadioGroupPrimitive.Item>
  );
}

export { RadioGroup, RadioGroupItem };
