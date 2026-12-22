import { cva } from "class-variance-authority";

export const badgeVariants = cva(
  "inline-flex items-center rounded px-2.5 py-0.5 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-zinc-950 focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "bg-zinc-900 text-zinc-50 hover:bg-zinc-900/80",
        secondary: "bg-zinc-200 text-zinc-600 border border-zinc-600",
        destructive: "bg-red-500 text-zinc-50 hover:bg-red-500/80",
        outline:
          "text-zinc-950 dark:text-zinc-50 bg-zinc-950 border border-zinc-700",
      },
    },
    defaultVariants: {
      variant: "outline",
    },
  },
);
