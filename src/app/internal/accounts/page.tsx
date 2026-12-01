import { AdminShell } from "@/components/admin/AdminShell";
import { AccountTemplateView } from "@/components/admin/accounts/AccountTemplateView";

/* Dev preview of /admin/accounts with sample values. 404 in production
   through the /internal layout. Save does nothing useful here. */
export default function AccountsPreview() {
  return (
    <AdminShell companyName="Inkbound AI" name="Preview" people={[]} setupRemaining={0} setupComplete>
      <AccountTemplateView
        companyId="preview"
        firstName="Elan"
        exampleUrl={null}
        initial={{
          usernames: [".collegerecruiting", ".d1recruit", "recruitingwithname"],
          name: "name | College Recruiting",
          bio: "Helping you get recruited to play college soccer\nFree recruiting tips every day",
          link: "https://inkbound.ai",
        }}
      />
    </AdminShell>
  );
}
