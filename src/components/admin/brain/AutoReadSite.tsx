"use client";

import { useEffect, useRef } from "react";

import { startBrainIngest } from "@/app/admin/brain/knowledge-actions";

/* Starts the first read of a company's website, once, from whichever
   dashboard page opened first. The layout only draws this for a company
   that has a website and has never been read. Nothing is shown: the
   Company page shows the read and what came of it. */
export function AutoReadSite({ website }: { website: string }) {
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !website.trim()) return;
    started.current = true;
    void startBrainIngest({ website });
  }, [website]);
  return null;
}
