import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  findMany: vi.fn(),
  create: vi.fn(),
  findFirst: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  count: vi.fn(),
  settingFindMany: vi.fn(),
  settingUpdateMany: vi.fn(),
}));

vi.mock("@/lib/get-auth-data", () => ({ getAuthData: mocks.getAuthData }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/prisma-client", () => ({
  prisma: {
    emailTemplate: {
      findMany: mocks.findMany,
      create: mocks.create,
      findFirst: mocks.findFirst,
      update: mocks.update,
      delete: mocks.delete,
      count: mocks.count,
    },
    emailTemplateKindSetting: {
      findMany: mocks.settingFindMany,
      updateMany: mocks.settingUpdateMany,
    },
  },
}));

const collection = await import("../route");
const item = await import("../[id]/route");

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

const jsonRequest = (body: unknown) =>
  new Request("http://localhost/api/organization/email-templates", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAuthData.mockResolvedValue(adminSession);
  mocks.findMany.mockResolvedValue([customRow]);
  mocks.create.mockResolvedValue(customRow);
  mocks.findFirst.mockResolvedValue({ id: customRow.id, kind: customRow.kind });
  mocks.update.mockResolvedValue(customRow);
  mocks.delete.mockResolvedValue(customRow);
  mocks.count.mockResolvedValue(1);
  mocks.settingFindMany.mockResolvedValue([]);
  mocks.settingUpdateMany.mockResolvedValue({ count: 0 });
});

describe("GET /api/organization/email-templates", () => {
  it("returns the system templates plus the organization's custom templates", async () => {
    const response = await collection.GET();
    expect(response.status).toBe(200);
    const { templates } = await response.json();
    expect(
      templates.some(
        (template: { source: string }) => template.source === "system",
      ),
    ).toBe(true);
    expect(templates).toContainEqual(
      expect.objectContaining({
        id: "tpl-1",
        source: "custom",
        name: "Meine Mahnung",
      }),
    );
    expect(mocks.findMany).toHaveBeenCalledWith({
      where: { organizationId: "org-1" },
      orderBy: { createdAt: "asc" },
    });
  });

  it("marks the built-in template as default until a custom one is flagged", async () => {
    const response = await collection.GET();
    const { templates } = await response.json();
    const system = templates.find(
      (template: { id: string }) => template.id === "system:REMINDER_2",
    );
    const custom = templates.find(
      (template: { id: string }) => template.id === "tpl-1",
    );
    expect(system).toMatchObject({ isDefault: true, hidden: false });
    expect(custom).toMatchObject({ isDefault: false });
  });

  it("carries a flagged default and a hidden built-in template to the list", async () => {
    mocks.findMany.mockResolvedValue([{ ...customRow, isDefault: true }]);
    mocks.settingFindMany.mockResolvedValue([
      { kind: "REMINDER_2", systemHidden: true },
    ]);

    const response = await collection.GET();
    const { templates } = await response.json();
    const system = templates.find(
      (template: { id: string }) => template.id === "system:REMINDER_2",
    );
    const custom = templates.find(
      (template: { id: string }) => template.id === "tpl-1",
    );
    expect(system).toMatchObject({ isDefault: false, hidden: true });
    expect(custom).toMatchObject({ isDefault: true });
  });

  it("requires a session", async () => {
    mocks.getAuthData.mockResolvedValue(null);
    expect((await collection.GET()).status).toBe(401);
  });
});

describe("POST /api/organization/email-templates", () => {
  it("is admin-only", async () => {
    mocks.getAuthData.mockResolvedValue(memberSession);
    const response = await collection.POST(
      jsonRequest({
        name: "Meine Mahnung",
        kind: "REMINDER_2",
        subject: "Mahnung {{invoiceNumber}}",
        bodyHtml: "<p>Hallo</p>",
      }),
    );
    expect(response.status).toBe(403);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects unknown placeholders", async () => {
    const response = await collection.POST(
      jsonRequest({
        name: "Meine Mahnung",
        kind: "REMINDER_2",
        subject: "Hallo {{unknown}}",
        bodyHtml: "<p>Hallo</p>",
      }),
    );
    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("stores a sanitized template scoped to the session organization", async () => {
    const response = await collection.POST(
      jsonRequest({
        name: "Meine Mahnung",
        kind: "REMINDER_2",
        subject: "Mahnung {{invoiceNumber}}",
        bodyHtml: "<p>Hallo</p><script>alert(1)</script>",
      }),
    );
    expect(response.status).toBe(201);
    expect(mocks.create).toHaveBeenCalledWith({
      data: {
        organizationId: "org-1",
        name: "Meine Mahnung",
        kind: "REMINDER_2",
        subject: "Mahnung {{invoiceNumber}}",
        bodyHtml: "<p>Hallo</p>",
      },
    });
  });
});

describe("PATCH /api/organization/email-templates/[id]", () => {
  it("only updates a template owned by the organization", async () => {
    mocks.findFirst.mockResolvedValue(null);
    const response = await item.PATCH(
      jsonRequest({
        name: "Meine Mahnung",
        kind: "REMINDER_2",
        subject: "Mahnung {{invoiceNumber}}",
        bodyHtml: "<p>Hallo</p>",
      }),
      { params: Promise.resolve({ id: "tpl-1" }) },
    );
    expect(response.status).toBe(404);
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { id: "tpl-1", organizationId: "org-1" },
      select: { id: true, kind: true },
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("updates a custom template", async () => {
    const response = await item.PATCH(
      jsonRequest({
        name: "Meine Mahnung",
        kind: "REMINDER_2",
        subject: "Mahnung {{invoiceNumber}}",
        bodyHtml: "<p>Hallo {{customerName}}</p>",
      }),
      { params: Promise.resolve({ id: "tpl-1" }) },
    );
    expect(response.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: "tpl-1" },
      data: expect.objectContaining({
        name: "Meine Mahnung",
        bodyHtml: "<p>Hallo {{customerName}}</p>",
      }),
    });
    expect(mocks.update.mock.calls[0][0].data).not.toHaveProperty("isDefault");
  });

  it("drops the default when the template moves to another purpose", async () => {
    mocks.count.mockResolvedValue(0);
    const response = await item.PATCH(
      jsonRequest({
        name: "Meine Mahnung",
        kind: "REMINDER_1",
        subject: "Mahnung {{invoiceNumber}}",
        bodyHtml: "<p>Hallo</p>",
      }),
      { params: Promise.resolve({ id: "tpl-1" }) },
    );
    expect(response.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: "tpl-1" },
      data: expect.objectContaining({ kind: "REMINDER_1", isDefault: false }),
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
});

describe("DELETE /api/organization/email-templates/[id]", () => {
  it("deletes only a template inside the organization", async () => {
    const response = await item.DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: "tpl-1" }),
    });
    expect(response.status).toBe(200);
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { id: "tpl-1", organizationId: "org-1" },
      select: { id: true, kind: true },
    });
    expect(mocks.delete).toHaveBeenCalledWith({ where: { id: "tpl-1" } });
    expect(mocks.settingUpdateMany).not.toHaveBeenCalled();
  });

  it("answers 404 when the template is absent", async () => {
    mocks.findFirst.mockResolvedValue(null);
    const response = await item.DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: "tpl-missing" }),
    });
    expect(response.status).toBe(404);
    expect(mocks.delete).not.toHaveBeenCalled();
  });

  it("shows the built-in template again once the last custom one is gone", async () => {
    mocks.count.mockResolvedValue(0);
    const response = await item.DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: "tpl-1" }),
    });
    expect(response.status).toBe(200);
    expect(mocks.settingUpdateMany).toHaveBeenCalledWith({
      where: {
        organizationId: "org-1",
        kind: "REMINDER_2",
        systemHidden: true,
      },
      data: { systemHidden: false },
    });
  });
});
