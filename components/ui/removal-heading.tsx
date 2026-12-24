"use client";

import type { ReactNode } from "react";
import { useRemovalFocus } from "./use-removal-focus";

/** A list's heading, which takes focus when a row (one of `count`) is removed. */
export function RemovalHeading({
  as: Heading = "h2",
  count,
  className,
  children,
}: {
  as?: "h1" | "h2";
  count: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRemovalFocus<HTMLHeadingElement>(count);
  return (
    <Heading ref={ref} tabIndex={-1} className={className}>
      {children}
    </Heading>
  );
}
