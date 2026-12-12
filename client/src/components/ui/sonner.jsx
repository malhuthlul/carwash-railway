import { Toaster as Sonner } from 'sonner';

const Toaster = (props) => (
  <Sonner
    className="toaster group"
    toastOptions={{ classNames: { toast: 'rounded-xl! shadow-lifted! border-border! font-sans!' } }}
    {...props}
  />
);

export { Toaster };
