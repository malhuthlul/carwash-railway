import { DropdownMenu as DM } from 'radix-ui';
import { cn } from '@/lib/utils';

const DropdownMenu = (props) => <DM.Root {...props} />;
const DropdownMenuTrigger = (props) => <DM.Trigger {...props} />;

function DropdownMenuContent({ className, sideOffset = 6, ...props }) {
  return (
    <DM.Portal>
      <DM.Content
        sideOffset={sideOffset}
        className={cn('z-50 min-w-[10rem] overflow-hidden rounded-xl border bg-popover p-1 text-popover-foreground shadow-lifted data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95', className)}
        {...props}
      />
    </DM.Portal>
  );
}

function DropdownMenuItem({ className, ...props }) {
  return (
    <DM.Item
      className={cn("relative flex cursor-default items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none select-none focus:bg-accent focus:text-accent-foreground data-[disabled]:opacity-50 [&_svg:not([class*='size-'])]:size-4 [&_svg]:text-muted-foreground", className)}
      {...props}
    />
  );
}

const DropdownMenuLabel = ({ className, ...props }) => <DM.Label className={cn('px-2.5 py-1.5 text-xs text-muted-foreground', className)} {...props} />;
const DropdownMenuSeparator = ({ className, ...props }) => <DM.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />;

export { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator };
