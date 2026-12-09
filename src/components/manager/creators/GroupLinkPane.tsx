"use client";

import { Check, Copy, RotateCcw } from "lucide-react";
import { useEffect, useState, useTransition } from "react";

import { creatorGroupLink } from "@/app/manager/creators/actions";
import { Pill } from "@/components/kit";

/* The company's group link: one link for a group chat, everyone who opens
   it joins as an invited creator. New link replaces it (the old one stops). */
export function GroupLinkPane({ companyId }: { companyId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pending, startTransition] = useTransition();

  const load = (reset: boolean) =>
    startTransition(async () => {
      setError(null);
      const result = await creatorGroupLink(companyId, reset);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setUrl(result.url);
      setCopied(false);
      setConfirmReset(false);
    });

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Could not copy. Select the link instead.");
    }
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex h-[50px] items-center rounded-ops-sm border border-line bg-fill-quiet px-3.5">
        <span className="min-w-0 flex-1 select-all truncate text-[14.5px] font-semibold text-ink">
          {url ?? (pending ? "Making link…" : "")}
        </span>
      </div>
      {error ? <p className="m-0 text-[13px] font-semibold text-danger">{error}</p> : null}
      <Pill icon={copied ? Check : Copy} onClick={() => void copy()} disabled={!url}>
        {copied ? "Copied" : "Copy link"}
      </Pill>
      <div className="flex h-5 items-center justify-center">
        {confirmReset ? (
          <button
            type="button"
            onClick={() => load(true)}
            disabled={pending}
            className="cursor-pointer border-none bg-transparent p-0 text-[13px] font-bold text-danger"
          >
            Old link stops working. Make new link
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            disabled={!url || pending}
            className="inline-flex cursor-pointer items-center gap-1.5 border-none bg-transparent p-0 text-[13px] font-bold text-slate-500 hover:text-ink"
          >
            <RotateCcw size={13} /> New link
          </button>
        )}
      </div>
    </div>
  );
}

