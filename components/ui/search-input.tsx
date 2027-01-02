import type { ComponentProps } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "./input";

export function SearchInput({ className, inputClassName, ...props }: ComponentProps<typeof Input> & { inputClassName?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <Input {...props} className={cn("pl-9", inputClassName)} />
    </div>
  );
}
