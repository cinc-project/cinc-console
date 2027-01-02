"use client";

import { Link2 } from "lucide-react";
import { useState } from "react";
import { Button } from "./button";

/** Copies the address of the page on screen, search and all. */
export function CopyLinkButton() {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: the address bar still has the link.
    }
  }

  return (
    <Button variant="secondary" onClick={copyLink}>
      <Link2 aria-hidden="true" className="h-4 w-4" />
      <span role="status">{copied ? "Link copied" : "Copy link"}</span>
    </Button>
  );
}
