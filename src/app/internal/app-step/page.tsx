import { AdminShell } from "@/components/admin/AdminShell";
import { AppStep } from "@/components/admin/app/AppStep";

/* Dev preview of the Get the app step. 404 in production through the
   /internal layout. The button calls the real action; look only. */
export default function AppStepPreview() {
  return (
    <AdminShell companyName="Inkbound AI" name="Preview" people={[]} setupRemaining={3} setupComplete={false}>
      <AppStep companyId="preview" email="elan@inkbound.ai" name="Elan" />
    </AdminShell>
  );
}
