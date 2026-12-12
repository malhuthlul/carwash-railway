import { cn } from '@/lib/utils';

function Card({ className, ...props }) {
  return <div data-slot="card" className={cn('flex flex-col rounded-2xl border border-border/70 bg-card text-card-foreground shadow-raised', className)} {...props} />;
}
function CardHeader({ className, ...props }) {
  return <div data-slot="card-header" className={cn('flex items-start justify-between gap-3 px-5 pt-5', className)} {...props} />;
}
function CardTitle({ className, ...props }) {
  return <div data-slot="card-title" className={cn('text-[15px] leading-tight font-semibold', className)} {...props} />;
}
function CardDescription({ className, ...props }) {
  return <div data-slot="card-description" className={cn('text-muted-foreground text-sm', className)} {...props} />;
}
function CardContent({ className, ...props }) {
  return <div data-slot="card-content" className={cn('px-5 py-4', className)} {...props} />;
}

export { Card, CardHeader, CardTitle, CardDescription, CardContent };
