import { AdminShell } from "@/components/admin/AdminShell";
import { AccountTemplateView } from "@/components/admin/accounts/AccountTemplateView";

/* Dev preview of /admin/accounts with sample values. 404 in production
   through the /internal layout. Save does nothing useful here. */
export default async function AccountsPreview({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  /* ?done=1 shows the step done reward. */
  const done = (await searchParams).done === "1";
  return (
    <AdminShell companyName="Inkbound AI" name="Preview" people={[]} setupRemaining={0} setupComplete>
      <AccountTemplateView
        companyId="preview"
        exampleUrl={null}
        previewStepDone={done ? { done: 3, total: 6, next: { title: "Add product media", href: "/onboarding/media" } } : null}
        initial={{
          usernames: [".collegerecruiting", ".d1recruit", "recruitingwithname"],
          name: "name | College Recruiting",
          bio: "Helping you get recruited to play college soccer\nFree recruiting tips every day",
          link: "https://inkbound.ai",
          niche: "college recruitment",
        }}
      />
    </AdminShell>
  );
}
