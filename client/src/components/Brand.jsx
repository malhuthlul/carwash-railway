import { cn } from '@/lib/utils';

/** Droplet mark + business name. */
export default function Brand({ name, className, compact = false }) {
  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      <div className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-gradient-to-b from-[#16a3bd] to-[#0b7a8f] shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_2px_6px_rgb(11_122_143/0.45)]">
        <svg viewBox="0 0 24 24" className="size-4.5 text-white" fill="currentColor" aria-hidden="true">
          <path d="M12 2.5c-.4 0-.8.2-1 .6C9.3 6 6 10.4 6 14a6 6 0 0 0 12 0c0-3.6-3.3-8-5-10.9-.2-.4-.6-.6-1-.6Zm-2.6 12.2a.9.9 0 0 1 .9.9 1.9 1.9 0 0 0 1.9 1.9.9.9 0 1 1 0 1.8 3.7 3.7 0 0 1-3.7-3.7c0-.5.4-.9.9-.9Z" />
        </svg>
      </div>
      {!compact && <span className="truncate font-semibold tracking-tight">{name}</span>}
    </div>
  );
}
