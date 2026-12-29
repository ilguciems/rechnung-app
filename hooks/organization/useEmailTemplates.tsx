"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { ROUTES } from "@/lib/api-routes";
import type {
  EmailTemplate,
  EmailTemplateFormValues,
  EmailTemplatePreferencesValues,
} from "@/lib/email-templates";

export const EMAIL_TEMPLATES_QUERY_KEY = ["email-templates"] as const;

async function readError(res: Response, fallback: string): Promise<never> {
  const data = await res.json().catch(() => null);
  throw new Error(data?.error ?? fallback);
}

export const useEmailTemplates = () =>
  useQuery<{ templates: EmailTemplate[] }, Error>({
    queryKey: EMAIL_TEMPLATES_QUERY_KEY,
    queryFn: async () => {
      const res = await fetch(ROUTES.ORGANIZATION_EMAIL_TEMPLATES);
      if (!res.ok)
        return readError(res, "Vorlagen konnten nicht geladen werden");
      return res.json();
    },
  });

export function useSaveEmailTemplate(id?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: EmailTemplateFormValues) => {
      const res = await fetch(
        id
          ? ROUTES.ORGANIZATION_EMAIL_TEMPLATE(id)
          : ROUTES.ORGANIZATION_EMAIL_TEMPLATES,
        {
          method: id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      if (!res.ok)
        return readError(res, "Vorlage konnte nicht gespeichert werden");
      return res.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: EMAIL_TEMPLATES_QUERY_KEY,
      });
      toast.success("Vorlage erfolgreich gespeichert");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useUpdateEmailTemplatePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: EmailTemplatePreferencesValues) => {
      const res = await fetch(ROUTES.ORGANIZATION_EMAIL_TEMPLATE_PREFERENCES, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok)
        return readError(res, "Vorlage konnte nicht gespeichert werden");
      return res.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: EMAIL_TEMPLATES_QUERY_KEY,
      });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useDeleteEmailTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(ROUTES.ORGANIZATION_EMAIL_TEMPLATE(id), {
        method: "DELETE",
      });
      if (!res.ok)
        return readError(res, "Vorlage konnte nicht gelöscht werden");
      return res.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: EMAIL_TEMPLATES_QUERY_KEY,
      });
      toast.success("Vorlage erfolgreich gelöscht");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}
