"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { removeCompany } from "@/app/ops/companies/[id]/actions";
import { Modal, Pill } from "@/components/kit";
import { reloadIfNotOps } from "@/lib/ops/session";
import type { Company } from "@/lib/ops/types";

/* Remove company, on the company's header: a quiet bin that opens the
   typed confirmation. */
export function RemoveCompany({ company }: { company: Company }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = !busy && text.trim().toLowerCase() === "remove this company";

  const close = () => {
    if (busy) return;
    setOpen(false);
    setText("");
    setError(null);
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await removeCompany({ companyId: company.id });
      if (!result.ok) {
        if (!reloadIfNotOps(result.error)) setError(result.error);
        return;
      }
      router.push("/ops/companies");
      router.refresh();
    } catch {
      setError("The company could not be removed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label="Remove company"
        title="Remove company"
        onClick={() => setOpen(true)}
        className="inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center border-none bg-transparent text-slate-400 transition-colors duration-[160ms] rounded-pill hover:bg-danger-soft hover:text-danger"
      >
        <Trash2 size={16} />
      </button>
      {open ? (
        <Modal title={`Remove ${company.name}`} onClose={close}>
          <div className="flex flex-col gap-3.5">
            <p className="m-0 text-[14px] font-semibold leading-[1.55] text-slate-500">
              Its admin, campaign managers and creators lose access. There is no undo.
            </p>
            <label className="flex flex-col gap-[7px]">
              <span className="text-[13px] font-semibold text-slate-500">
                Type <b className="text-ink">remove this company</b>
              </span>
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                autoFocus
                className="box-border w-full border border-line bg-white px-3.5 py-3 text-[14.5px] font-semibold text-ink outline-none rounded-ops-sm"
              />
            </label>
            {error ? (
              <p role="alert" className="m-0 text-[13px] font-semibold text-danger">
                {error}
              </p>
            ) : null}
            <div className="flex gap-2.5">
              <Pill variant="quiet" onClick={close} className="flex-1">
                Cancel
              </Pill>
              <Pill
                variant="danger"
                icon={Trash2}
                disabled={!ready}
                loading={busy}
                onClick={() => void confirm()}
                className="flex-1"
              >
                Remove company
              </Pill>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
