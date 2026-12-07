/* Where the web sends someone after they join a company, by the seat they
   hold in THAT company. A company admin goes to the dashboard: its
   onboarding steps are there, and there is no onboarding chat. Creators
   have no web dashboard. */
export function inviteDestination(memberRole: string | null | undefined): string | null {
  if (memberRole === "company_admin") return "/admin";
  if (memberRole === "campaign_manager") return "/manager";
  return null;
}
