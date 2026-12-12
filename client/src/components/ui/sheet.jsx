import { Dialog as SheetPrimitive } from 'radix-ui';
import { XIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const Sheet = (props) => <SheetPrimitive.Root data-slot="sheet" {...props} />;

function SheetContent({ className, children, side = 'end', ...props }) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-ink/40" />
      <SheetPrimitive.Content
        className={cn(
          'bg-card data-[state=open]:animate-in data-[state=closed]:animate-out fixed z-50 flex flex-col gap-4 shadow-lifted transition ease-in-out data-[state=closed]:duration-200 data-[state=open]:duration-300',
          'inset-y-0 h-full w-full sm:max-w-xl border-s end-0 data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right rtl:data-[state=closed]:slide-out-to-left rtl:data-[state=open]:slide-in-from-left',
          side === 'start' && 'start-0 end-auto border-e border-s-0',
          className
        )}
        {...props}
      >
        {children}
        <SheetPrimitive.Close className="absolute top-4 end-4 rounded-md p-1 opacity-60 hover:opacity-100 [&_svg]:size-4">
          <XIcon />
          <span className="sr-only">Close</span>
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}
const SheetHeader = ({ className, ...props }) => <div className={cn('flex flex-col gap-1.5 p-5 border-b', className)} {...props} />;
const SheetTitle = ({ className, ...props }) => <SheetPrimitive.Title className={cn('font-semibold text-lg', className)} {...props} />;
const SheetDescription = ({ className, ...props }) => <SheetPrimitive.Description className={cn('text-muted-foreground text-sm', className)} {...props} />;

export { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription };
