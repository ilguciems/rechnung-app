export const ROUTES = {
  COMPANY: "/api/company",
  COMPANY_LOGO: "/api/company/logo",
  DASHBOARD: "/api/dashboard",

  INVOICES: "/api/invoices",
  INVOICES_LAST: "/api/invoices/last",
  INVOICES_SEARCH: (params: URLSearchParams) =>
    `/api/invoices?${params.toString()}`,
  INVOICE: (id: string) => `/api/invoices/${id}`,
  INVOICE_DISPATCH: (id: string) => `/api/invoices/${id}/dispatch`,
  INVOICE_STORNO: (id: string) => `/api/invoices/${id}/storno`,
  INVOICE_PDF: (id: string) => `/api/invoices/${id}/pdf-invoice`,
  INVOICE_EINVOICE: (id: string, format?: string) =>
    `/api/invoices/${id}/e-invoice${format ? `?format=${format}` : ""}`,
  REMINDER_PDF: (id: string) => `/api/invoices/${id}/payment-reminder`,
  INVOICE_SEND_EMAIL: (invoiceId: string) =>
    `/api/invoices/${invoiceId}/send-invoice`,
  INVOICE_SEND_REMINDER_EMAIL: (invoiceId: string, level?: number) =>
    `/api/invoices/${invoiceId}/send-reminder?level=${level}`,
  CUSTOMERS_SEARCH: (type: string) =>
    `/api/customers/search?${type === "customers" ? "type=customers" : type === "products" ? "type=products" : ""}`,

  // ORGANIZATION: "/api/organization",

  INVITE_ORGANIZATION: "/api/organization/invite",
  INVITE_ORGANIZATION_ACCEPT: "/api/organization/invite/accept",
  ORGANIZATION_NAME: "/api/organization/name",
  ORGANIZATION_MEMBERSHIP_MY: "/api/organization/membership/my",
  ORGANIZATION_LOGS: "/api/organization/logs",
  ORGANIZATION_MEMBERSHIP: "/api/organization/membership",
  ORGANIZATION_PENDING_INVITATIONS: "/api/organization/invite/pending",
  ORGANIZATION_CONFIG_MAIL: "/api/organization/config/mail",
  ORGANIZATION_MAIL_STATUS: "/api/organization/config/mail/status",
  ORGANIZATION_EMAIL_TEMPLATES: "/api/organization/email-templates",
  ORGANIZATION_EMAIL_TEMPLATE_PREFERENCES:
    "/api/organization/email-templates/preferences",
  ORGANIZATION_EMAIL_TEMPLATE: (id: string) =>
    `/api/organization/email-templates/${id}`,
  ORGANIZATION_STATS: (range: string) =>
    `/api/organization/stats?range=${range}`,
};
