"use client";

import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import {
  Bold,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";

const CONTENT_CLASS = [
  "bg-gray-50 dark:bg-gray-900",
  "[&_.ProseMirror]:min-h-32 [&_.ProseMirror]:px-3.5 [&_.ProseMirror]:py-3 [&_.ProseMirror]:text-sm [&_.ProseMirror]:leading-6",
  "[&_.ProseMirror_p]:mb-3 [&_.ProseMirror_p:last-child]:mb-0",
  "[&_.ProseMirror_h2]:mt-3 [&_.ProseMirror_h2]:mb-2 [&_.ProseMirror_h2]:text-lg [&_.ProseMirror_h2]:font-semibold",
  "[&_.ProseMirror_h3]:mt-3 [&_.ProseMirror_h3]:mb-2 [&_.ProseMirror_h3]:text-base [&_.ProseMirror_h3]:font-semibold",
  "[&_.ProseMirror_ul]:mb-3 [&_.ProseMirror_ul]:list-disc [&_.ProseMirror_ul]:pl-6",
  "[&_.ProseMirror_ol]:mb-3 [&_.ProseMirror_ol]:list-decimal [&_.ProseMirror_ol]:pl-6",
  "[&_.ProseMirror_blockquote]:my-3 [&_.ProseMirror_blockquote]:border-l-[3px] [&_.ProseMirror_blockquote]:border-gray-300 [&_.ProseMirror_blockquote]:pl-3 [&_.ProseMirror_blockquote]:text-gray-500",
  "[&_.ProseMirror_a]:text-blue-600 [&_.ProseMirror_a]:underline",
  "[&_.ProseMirror_hr]:my-3 [&_.ProseMirror_hr]:border-t [&_.ProseMirror_hr]:border-gray-300",
].join(" ");

type ToolButtonProps = {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
};

function ToolButton({
  label,
  onClick,
  active = false,
  disabled = false,
  children,
}: ToolButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className="rounded-md border border-transparent p-1.5 text-gray-700 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 aria-pressed:bg-gray-200 aria-pressed:text-gray-950 dark:text-gray-200 dark:hover:bg-gray-700 dark:aria-pressed:bg-gray-600 dark:aria-pressed:text-white"
    >
      {children}
    </button>
  );
}

type RichTextEditorProps = {
  id: string;
  label: string;
  value: string;
  onChange: (html: string) => void;
  error?: string;
  disabled?: boolean;
};

export function RichTextEditor({
  id,
  label,
  value,
  onChange,
  error,
  disabled = false,
}: RichTextEditorProps) {
  const t = useTranslations("richTextEditor");
  const [mode, setMode] = useState<"visual" | "html">("visual");
  const lastEmitted = useRef(value);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: "https",
        },
      }),
    ],
    content: value,
    editorProps: {
      attributes: {
        id,
        "aria-label": label,
        "aria-invalid": error ? "true" : "false",
        "aria-describedby": error ? `${id}-error` : `${id}-hint`,
      },
    },
    onUpdate: ({ editor: current }) => {
      const html = current.isEmpty ? "" : current.getHTML();
      lastEmitted.current = html;
      onChange(html);
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (value === lastEmitted.current) return;
    if (editor.getHTML() === value) {
      lastEmitted.current = value;
      return;
    }
    editor.commands.setContent(value || "<p></p>", { emitUpdate: false });
    lastEmitted.current = value;
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current?.isActive("bold") ?? false,
      italic: current?.isActive("italic") ?? false,
      underline: current?.isActive("underline") ?? false,
      strike: current?.isActive("strike") ?? false,
      heading: current?.isActive("heading", { level: 2 }) ?? false,
      bulletList: current?.isActive("bulletList") ?? false,
      orderedList: current?.isActive("orderedList") ?? false,
      blockquote: current?.isActive("blockquote") ?? false,
      link: current?.isActive("link") ?? false,
      canUndo: current?.can().undo() ?? false,
      canRedo: current?.can().redo() ?? false,
    }),
  });

  const setLink = () => {
    if (!editor) return;
    const previous =
      (editor.getAttributes("link").href as string | undefined) ?? "";
    const url = window.prompt(t("linkPrompt"), previous || "https://");
    if (url === null) return;
    const trimmed = url.trim();
    if (trimmed === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: trimmed })
      .run();
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="ml-1 text-xs font-medium text-gray-700 dark:text-gray-200">
          {label}
        </span>
        <div
          role="tablist"
          aria-label={t("modeLabel")}
          className="flex gap-1 rounded-lg border border-gray-200 p-0.5 dark:border-gray-700"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "visual"}
            onClick={() => setMode("visual")}
            className={`rounded-md px-2 py-1 text-xs ${
              mode === "visual"
                ? "bg-gray-950 text-white dark:bg-white dark:text-gray-950"
                : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
            }`}
          >
            {t("visual")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "html"}
            onClick={() => setMode("html")}
            className={`rounded-md px-2 py-1 text-xs ${
              mode === "html"
                ? "bg-gray-950 text-white dark:bg-white dark:text-gray-950"
                : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
            }`}
          >
            {t("html")}
          </button>
        </div>
      </div>

      {mode === "visual" ? (
        <div
          className={`overflow-hidden rounded-lg border ${
            error
              ? "border-red-500 outline outline-1 outline-red-600 dark:border-red-400 dark:outline-red-400"
              : "border-gray-300 focus-within:border-gray-500 dark:border-gray-700 dark:focus-within:border-gray-400"
          }`}
        >
          <div className="flex flex-wrap items-center gap-0.5 border-b border-gray-200 bg-gray-50 p-1.5 dark:border-gray-700 dark:bg-gray-900">
            <ToolButton
              label={t("bold")}
              active={state?.bold}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleBold().run()}
            >
              <Bold className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              label={t("italic")}
              active={state?.italic}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
            >
              <Italic className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              label={t("underline")}
              active={state?.underline}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
            >
              <Underline className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              label={t("strike")}
              active={state?.strike}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleStrike().run()}
            >
              <Strikethrough className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              label={t("heading")}
              active={state?.heading}
              disabled={disabled || !editor}
              onClick={() =>
                editor?.chain().focus().toggleHeading({ level: 2 }).run()
              }
            >
              <Heading2 className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              label={t("bulletList")}
              active={state?.bulletList}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              label={t("orderedList")}
              active={state?.orderedList}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            >
              <ListOrdered className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              label={t("quote")}
              active={state?.blockquote}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            >
              <Quote className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              label={state?.link ? t("unlink") : t("link")}
              active={state?.link}
              disabled={disabled || !editor}
              onClick={setLink}
            >
              {state?.link ? (
                <Unlink className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Link2 className="h-4 w-4" aria-hidden="true" />
              )}
            </ToolButton>
            <span className="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-700" />
            <ToolButton
              label={t("undo")}
              disabled={disabled || !editor || !state?.canUndo}
              onClick={() => editor?.chain().focus().undo().run()}
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              label={t("redo")}
              disabled={disabled || !editor || !state?.canRedo}
              onClick={() => editor?.chain().focus().redo().run()}
            >
              <Redo2 className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
          </div>
          <div className={CONTENT_CLASS}>
            <EditorContent editor={editor} />
          </div>
        </div>
      ) : (
        <textarea
          id={`${id}-html`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={12}
          aria-label={t("htmlSourceLabel")}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
          className={`w-full rounded-lg border bg-gray-50 p-3.5 font-mono text-xs text-gray-900 transition-colors dark:bg-gray-900 dark:text-gray-100 ${
            error
              ? "border-red-500 outline-red-600 dark:border-red-400 dark:outline-red-400"
              : "border-gray-300 dark:border-gray-700"
          }`}
        />
      )}

      <p
        id={error ? `${id}-error` : `${id}-hint`}
        className={`min-h-4 text-xs ${
          error
            ? "text-red-700 dark:text-red-400"
            : "text-gray-600 dark:text-gray-400"
        }`}
      >
        {error ?? t("hint")}
      </p>
    </div>
  );
}
