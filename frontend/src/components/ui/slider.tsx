import * as React from "react";

import { cn } from "@/lib/utils";

const Slider = React.forwardRef<
  HTMLInputElement,
  Omit<React.ComponentProps<"input">, "type">
>(({ className, ...props }, ref) => (
  <input
    type="range"
    ref={ref}
    className={cn(
      "h-2 w-full cursor-pointer appearance-none rounded-full bg-zinc-700 accent-hit-pink-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900",
      className,
    )}
    {...props}
  />
));
Slider.displayName = "Slider";

export { Slider };
