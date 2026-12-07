import { AdminShell } from "@/components/admin/AdminShell";
import { ScoutView } from "@/components/scout/ScoutView";

/* Dev preview of Scout before a company's first search. 404 in production
   through the /internal layout. */
export default function ScoutIntroPreview() {
  return (
    <AdminShell companyName="Inkbound AI" name="Preview" people={[]} setupRemaining={1} setupComplete={false}>
      <ScoutView
        initial={{ companyId: "preview", companyName: "Inkbound AI", color: null, joinSlug: "inkbound", run: null, searches: [], left: 3, request: null, creators: [], suggestedBrief: "College soccer players" }}
        origin="http://localhost:3000"
      />
    </AdminShell>
  );
}
