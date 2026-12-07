import { Welcome } from "@/components/admin/onboarding/Welcome";

/* Dev preview of the company welcome screen. 404 in production through the
   /internal layout. */
export default function WelcomePreview() {
  return <Welcome companyId="preview" firstName="Elan" />;
}
