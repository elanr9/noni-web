"use client";

import { Check, RotateCcw } from "lucide-react";
import { useState, useTransition } from "react";

import { Pill } from "@/components/kit";

/* Emails a pending invite again as a reminder ("Don't forget to create your
   account and join {company}!"). Sits inside clickable rows, so the press
   never reaches the row. One send per page view. */
export function ResendInvite({
  resend,
  className = "",
}: {
  resend: () => Promise<{ ok: true } | { ok: false; error: string }>;
  className?: string;
}) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <span
      className={`inline-flex shrink-0 ${className}`}
      title={error ?? undefined}
      onClick={(e) => e.stopPropagation()}
    >
      <Pill
        size="sm"
        variant={sent ? "quiet" : "tint"}
        icon={sent ? Check : RotateCcw}
        loading={pending}
        disabled={sent}
        onClick={() => {
          if (pending || sent) return;
          setError(null);
          startTransition(async () => {
            const result = await resend();
            if (result.ok) setSent(true);
            else setError(result.error);
          });
        }}
      >
        {sent ? "Sent" : error ? "Try again" : "Resend"}
      </Pill>
    </span>
  );
}
