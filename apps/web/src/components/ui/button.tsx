"use client";
import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background,color,border,transform,box-shadow] duration-200 ease-[var(--ease)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-[18px] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-ink text-on-ink hover:bg-ink/88",
        accent:
          "bg-accent text-on-accent shadow-[0_8px_24px_-10px_var(--accent)] hover:bg-accent-deep hover:shadow-[0_10px_28px_-8px_var(--accent)]",
        outline: "border border-line-strong bg-surface text-ink hover:border-line-heavy hover:bg-surface-2",
        ghost: "text-body hover:bg-wash hover:text-ink",
        soft: "bg-wash text-ink hover:bg-line",
        danger: "border border-red/30 bg-red-bg text-red hover:border-red/60",
        link: "rounded-none px-0 text-ink underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-8 px-3.5 text-[13px]",
        md: "h-10 px-5 text-[14px]",
        lg: "h-12 px-6 text-[15px]",
        xl: "h-14 px-8 text-[16px]",
        icon: "size-10",
        "icon-sm": "size-8 [&_svg]:size-4",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean; loading?: boolean };

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, loading, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot.Root : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading && (
              <span className="absolute inset-0 grid place-items-center">
                <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              </span>
            )}
            <span className={cn("inline-flex items-center gap-2", loading && "opacity-0")}>{children}</span>
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };
