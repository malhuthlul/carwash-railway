import { cn } from '@/lib/utils';

const Table = ({ className, ...props }) => (
  <div data-slot="table-container" className="relative w-full overflow-x-auto">
    <table className={cn('w-full caption-bottom text-sm', className)} {...props} />
  </div>
);
const TableHeader = ({ className, ...props }) => <thead className={cn('[&_tr]:border-b bg-muted/60', className)} {...props} />;
const TableBody = ({ className, ...props }) => <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
const TableFooter = ({ className, ...props }) => <tfoot className={cn('bg-muted/50 border-t font-semibold [&>tr]:last:border-b-0', className)} {...props} />;
const TableRow = ({ className, ...props }) => <tr className={cn('border-b transition-colors hover:bg-muted/40 data-[state=selected]:bg-muted', className)} {...props} />;
const TableHead = ({ className, ...props }) => <th className={cn('h-10 px-3 text-start align-middle text-xs font-medium text-muted-foreground whitespace-nowrap first:ps-5 last:pe-5', className)} {...props} />;
const TableCell = ({ className, ...props }) => <td className={cn('px-3 py-3 align-middle whitespace-nowrap first:ps-5 last:pe-5', className)} {...props} />;

export { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell };
