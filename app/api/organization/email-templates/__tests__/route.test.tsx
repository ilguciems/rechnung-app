import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthData: vi.fn(),
  findMany: vi.fn(),
  create: vi.fn(),
  findFirst: vi.fn(),
  update: vi.fn(),
  deleteMany: vi.fn(),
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
      deleteMany: mocks.deleteMany,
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
  mocks.findFirst.mockResolvedValue({ id: customRow.id });
  mocks.update.mockResolvedValue(customRow);
  mocks.deleteMany.mockResolvedValue({ count: 1 });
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
      select: { id: true },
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
  });
});

describe("DELETE /api/organization/email-templates/[id]", () => {
  it("deletes only a template inside the organization", async () => {
    const response = await item.DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: "tpl-1" }),
    });
    expect(response.status).toBe(200);
    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: { id: "tpl-1", organizationId: "org-1" },
    });
  });

  it("answers 404 when the template is absent", async () => {
    mocks.deleteMany.mockResolvedValue({ count: 0 });
    const response = await item.DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: "tpl-missing" }),
    });
    expect(response.status).toBe(404);
  });
});
