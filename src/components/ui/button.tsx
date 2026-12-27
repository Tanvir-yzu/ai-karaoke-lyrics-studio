import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import { clsx } from "clsx";
const button = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg transition-colors focus-visible:outline-2 disabled:opacity-40",
  {
    variants: {
      variant: { default: "primary", outline: "outlineBtn", ghost: "ghost" },
    },
  },
);
export function Button({
  variant = "outline",
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "default" | "outline" | "ghost";
}) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={twMerge(clsx(button({ variant }), className))}
      {...props}
    />
  );
}
