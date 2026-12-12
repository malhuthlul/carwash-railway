import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

const TooltipProvider = ({ delayDuration = 150, ...props }) => <TooltipPrimitive.Provider delayDuration={delayDuration} {...props} />;
const Tooltip = (props) => <TooltipPrimitive.Root {...props} />;
const TooltipTrigger = (props) => <TooltipPrimitive.Trigger {...props} />;

function TooltipContent({ className, sideOffset = 6, children, ...props }) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={sideOffset}
        className={cn('z-50 max-w-xs rounded-md bg-ink px-3 py-1.5 text-xs text-white shadow-lifted animate-in fade-in-0 zoom-in-95', className)}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
