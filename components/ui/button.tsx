import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-accent text-ink shadow-[0_10px_32px_-12px_rgba(56,189,248,0.75)] hover:bg-[#7dd3fc] active:bg-[#5cc9f5]',
        secondary: 'border border-edge bg-card text-paper hover:border-accent/60 hover:bg-[#1a2336]',
        ghost: 'text-muted hover:bg-white/5 hover:text-paper',
        subtle: 'border border-transparent bg-white/5 text-paper hover:bg-white/10',
        danger: 'text-[#fda4af] hover:bg-bad/10',
      },
      size: {
        sm: 'h-8 gap-1.5 rounded-lg px-2.5 text-xs',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-5 text-[15px]',
        icon: 'h-8 w-8 rounded-lg',
      },
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'md',
    },
  }
);

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { buttonVariants };
