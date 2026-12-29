"use client";

import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Button,
  ConfirmationModal,
  IconButton,
  Skeleton,
} from "@/app/components";
import { cardClass } from "@/app/components/surface";
import { useDeleteEmailTemplate, useEmailTemplates } from "@/hooks";
import {
  EMAIL_TEMPLATE_KINDS,
  type EmailTemplate,
  type EmailTemplateKind,
  SYSTEM_EMAIL_TEMPLATES,
} from "@/lib/email-templates";
import {
  EmailTemplateEditorModal,
  type EmailTemplateEditorMode,
} from "./EmailTemplateEditorModal";

const KIND_LABEL_KEYS = {
  INVOICE: "kindInvoice",
  STORNO: "kindStorno",
  REMINDER_1: "kindReminder1",
  REMINDER_2: "kindReminder2",
  REMINDER_3: "kindReminder3",
} as const satisfies Record<EmailTemplateKind, string>;

const SKELETON_KEYS = ["template-1", "template-2", "template-3"];

type EditorState = {
  mode: EmailTemplateEditorMode;
  template: EmailTemplate | null;
  defaultKind: EmailTemplateKind;
};

export function EmailTemplatesManager() {
  const t = useTranslations("organization.emailTemplates");
  const { data, isLoading, isError } = useEmailTemplates();
  const deleteTemplate = useDeleteEmailTemplate();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [deleting, setDeleting] = useState<EmailTemplate | null>(null);

  const templates = data?.templates ?? SYSTEM_EMAIL_TEMPLATES;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl">{t("title")}</h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
            {t("description")}
          </p>
        </div>
        <Button
          type="button"
          onClick={() =>
            setEditor({
              mode: "create",
              template: null,
              defaultKind: "INVOICE",
            })
          }
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("newTemplate")}
        </Button>
      </div>

      {isError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
          {t("loadError")}
        </div>
      )}

      {isLoading ? (
        <div
          role="status"
          aria-busy="true"
          aria-label={t("loading")}
          className={`${cardClass} space-y-3`}
        >
          {SKELETON_KEYS.map((key) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-64" />
              </div>
              <Skeleton className="h-8 w-24" />
            </div>
          ))}
        </div>
      ) : (
        EMAIL_TEMPLATE_KINDS.map((kind) => {
          const group = templates.filter((template) => template.kind === kind);
          if (group.length === 0) return null;
          return (
            <section key={kind} className={cardClass}>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-700 dark:text-gray-200">
                {t(KIND_LABEL_KEYS[kind])}
              </h3>
              <ul className="mt-3 divide-y divide-gray-200 rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
                {group.map((template) => {
                  const isCustom = template.source === "custom";
                  return (
                    <li
                      key={template.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium">
                            {template.name}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              isCustom
                                ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                                : "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                            }`}
                          >
                            {isCustom ? t("customBadge") : t("systemBadge")}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-gray-500 dark:text-gray-400">
                          {template.subject}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        {isCustom && (
                          <IconButton
                            label={`${t("edit")}: ${template.name}`}
                            size="sm"
                            onClick={() =>
                              setEditor({
                                mode: "edit",
                                template,
                                defaultKind: template.kind,
                              })
                            }
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </IconButton>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setEditor({
                              mode: "duplicate",
                              template,
                              defaultKind: template.kind,
                            })
                          }
                        >
                          <Copy className="h-4 w-4" aria-hidden="true" />
                          {t("duplicate")}
                        </Button>
                        {isCustom && (
                          <IconButton
                            label={`${t("delete")}: ${template.name}`}
                            size="sm"
                            onClick={() => setDeleting(template)}
                          >
                            <Trash2
                              className="h-4 w-4 text-red-600 dark:text-red-400"
                              aria-hidden="true"
                            />
                          </IconButton>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}

      {editor && (
        <EmailTemplateEditorModal
          key={`${editor.mode}:${editor.template?.id ?? "new"}`}
          mode={editor.mode}
          template={editor.template}
          defaultKind={editor.defaultKind}
          onClose={() => setEditor(null)}
        />
      )}

      <ConfirmationModal
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          deleteTemplate.mutate(deleting.id, {
            onSuccess: () => setDeleting(null),
          });
        }}
        title={t("deleteTitle")}
        description={
          deleting ? t("deleteDescription", { name: deleting.name }) : undefined
        }
        confirmText={t("delete")}
        cancelText={t("cancel")}
        tone="danger"
        isPending={deleteTemplate.isPending}
      />
    </div>
  );
}
