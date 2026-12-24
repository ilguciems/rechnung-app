/** Client-facing page paths; API paths live in `lib/api-routes.ts`. */
export const APP_ROUTES = {
  DASHBOARD: "/",
  ONBOARDING: "/onboarding",
  INVOICES: "/invoices",
  INVOICES_NEW: "/invoices/new",
  COMPANY: "/company",
  COMPANY_LOGO: "/company/logo",
  ADMIN: "/admin",
  PROFILE: (userId: string) => `/profile/${userId}`,
  ORGANIZATION_ADMIN: (orgId: string) => `/organization/${orgId}/admin`,
} as const;
