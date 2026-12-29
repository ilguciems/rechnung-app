import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  transaction: vi.fn(),
  findMany: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  update: vi.fn(),
  count: vi.fn(),
  upsert: vi.fn(),
  settingFindMany: vi.fn(),
  settingUpdateMany: vi.fn(),
}));

vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/prisma-client", () => ({
  prisma: {
    $transaction: mocks.transaction,
    emailTemplate: {
      findMany: mocks.findMany,
      findFirst: mocks.findFirst,
      updateMany: mocks.updateMany,
      update: mocks.update,
      count: mocks.count,
    },
    emailTemplateKindSetting: {
      findMany: mocks.settingFindMany,
      updateMany: mocks.settingUpdateMany,
      upsert: mocks.upsert,
    },
  },
}));

const { PATCH } = await import("../route");

const customRow = {
  id: "tpl-1",
  organizationId: "org-1",
  name: "Meine Mahnung",
  kind: "REMINDER_2" as const,
  subject: "Mahnung {{invoiceNumber}}",
  bodyHtml: "<p>Hallo {{customerName}}</p>",
  isDefault: false,
  createdAt: new Date("2026-12-28T10:00:00.000Z"),
  updatedAt: new Date("2026-12-28T10:00:00.000Z"),
};

const adminSession = {
  user: { id: "user-1", name: "Ada" },
  org: { id: "org-1", role: "admin", companyId: "company-1" },
};

const memberSession = {
  user: { id: "user-2", name: "Bob" },
  org: { id: "org-1", role: "member", companyId: "company-1" },
};

const patchRequest = (body: unknown) =>
  new Request("http://localhost/api/organization/email-templates/preferences", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAuthData.mockResolvedValue(adminSession);
  mocks.transaction.mockImplementation(async (ops: unknown[]) => ops);
  mocks.findMany.mockResolvedValue([customRow]);
  mocks.findFirst.mockResolvedValue({ id: "tpl-1", kind: "REMINDER_2" });
  mocks.updateMany.mockResolvedValue({ count: 0 });
  mocks.update.mockResolvedValue(customRow);
  mocks.count.mockResolvedValue(1);
  mocks.upsert.mockResolvedValue({});
  mocks.settingFindMany.mockResolvedValue([]);
  mocks.settingUpdateMany.mockResolvedValue({ count: 0 });
});

describe("PATCH /api/organization/email-templates/preferences", () => {
  it("is admin-only", async () => {
    mocks.getAuthData.mockResolvedValue(memberSession);
    const response = await PATCH(
      patchRequest({ kind: "REMINDER_2", defaultTemplateId: "tpl-1" }),
    );
    expect(response.status).toBe(403);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects a request without any preference", async () => {
    const response = await PATCH(patchRequest({ kind: "REMINDER_2" }));
    expect(response.status).toBe(400);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("makes a custom template the default of its kind", async () => {
    const response = await PATCH(
      patchRequest({ kind: "REMINDER_2", defaultTemplateId: "tpl-1" }),
    );
    expect(response.status).toBe(200);
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { organizationId: "org-1", kind: "REMINDER_2" },
      data: { isDefault: false },
    });
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: "tpl-1" },
      data: { isDefault: true },
    });
  });

  it("answers 404 for a template of another organization", async () => {
    mocks.findFirst.mockResolvedValue(null);
    const response = await PATCH(
      patchRequest({ kind: "REMINDER_2", defaultTemplateId: "tpl-other" }),
    );
    expect(response.status).toBe(404);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects a template of another purpose", async () => {
    mocks.findFirst.mockResolvedValue({ id: "tpl-1", kind: "INVOICE" });
    const response = await PATCH(
      patchRequest({ kind: "REMINDER_2", defaultTemplateId: "tpl-1" }),
    );
    expect(response.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects a built-in id of another purpose", async () => {
    const response = await PATCH(
      patchRequest({
        kind: "REMINDER_2",
        defaultTemplateId: "system:INVOICE",
      }),
    );
    expect(response.status).toBe(400);
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("gives the default back to the built-in template and shows it again", async () => {
    const response = await PATCH(
      patchRequest({
        kind: "REMINDER_2",
        defaultTemplateId: "system:REMINDER_2",
      }),
    );
    expect(response.status).toBe(200);
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { organizationId: "org-1", kind: "REMINDER_2" },
      data: { isDefault: false },
    });
    expect(mocks.settingUpdateMany).toHaveBeenCalledWith({
      where: {
        organizationId: "org-1",
        kind: "REMINDER_2",
        systemHidden: true,
      },
      data: { systemHidden: false },
    });
  });

  it("refuses to hide the built-in template while no custom one exists", async () => {
    mocks.count.mockResolvedValue(0);
    const response = await PATCH(
      patchRequest({ kind: "REMINDER_2", systemHidden: true }),
    );
    expect(response.status).toBe(400);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("hides the built-in template once a custom one exists", async () => {
    const response = await PATCH(
      patchRequest({ kind: "REMINDER_2", systemHidden: true }),
    );
    expect(response.status).toBe(200);
    expect(mocks.upsert).toHaveBeenCalledWith({
      where: {
        organizationId_kind: { organizationId: "org-1", kind: "REMINDER_2" },
      },
      create: {
        organizationId: "org-1",
        kind: "REMINDER_2",
        systemHidden: true,
      },
      update: { systemHidden: true },
    });
  });
});
