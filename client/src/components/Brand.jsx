import GlowLogo from './GlowLogo.jsx';
import { cn } from '@/lib/utils';

/** Glow Area wordmark. Colour of GLOW follows `text-*` on the element. */
export default function Brand({ className, variant = 'wordmark' }) {
  return <GlowLogo variant={variant} className={cn('h-6 w-auto shrink-0', className)} />;
}
