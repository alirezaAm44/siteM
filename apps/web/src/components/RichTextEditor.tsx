"use client";

/**
 * Rich-text editor (TipTap v2) for CMS body fields.
 * Output HTML is sanitised server-side on save (allow-list in the API);
 * this component only produces the document HTML.
 */
import { useEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";

export default function RichTextEditor({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (html: string) => void;
  label?: string;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false, autolink: true }),
      Image,
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: value || "",
    editorProps: {
      attributes: { class: "tiptap-editor", "aria-label": label ?? "ویرایشگر متن" },
    },
    onUpdate: ({ editor: ed }) => onChange(ed.getHTML()),
  });

  // Keep the editor in sync when the parent loads a different document.
  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    if (current !== value && (value === "" || current === "<p></p>")) {
      editor.commands.setContent(value || "", false);
    }
  }, [editor, value]);

  if (!editor) return <p className="small">در حال بارگذاری ویرایشگر…</p>;

  const btn = (active: boolean) => (active ? "is-active" : undefined);

  return (
    <div>
      <div className="tiptap-toolbar" role="toolbar" aria-label="ابزار ویرایش">
        <button type="button" className={btn(editor.isActive("bold"))} onClick={() => editor.chain().focus().toggleBold().run()}>درشت</button>
        <button type="button" className={btn(editor.isActive("italic"))} onClick={() => editor.chain().focus().toggleItalic().run()}>کج</button>
        <button type="button" className={btn(editor.isActive("heading", { level: 2 }))} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>عنوان</button>
        <button type="button" className={btn(editor.isActive("bulletList"))} onClick={() => editor.chain().focus().toggleBulletList().run()}>• فهرست</button>
        <button type="button" className={btn(editor.isActive("orderedList"))} onClick={() => editor.chain().focus().toggleOrderedList().run()}>فهرست شماره‌دار</button>
        <button type="button" onClick={() => editor.chain().focus().setParagraph().run()}>متن عادی</button>
        <button
          type="button"
          className={btn(editor.isActive("link"))}
          onClick={() => {
            const url = window.prompt("نشانی پیوند:")?.trim();
            if (url) editor.chain().focus().setLink({ href: url }).run();
          }}
        >
          پیوند
        </button>
        <button
          type="button"
          onClick={() => {
            const url = window.prompt("نشانی تصویر (از کتابخانه رسانه):")?.trim();
            if (url) editor.chain().focus().setImage({ src: url }).run();
          }}
        >
          تصویر
        </button>
        <button type="button" onClick={() => editor.chain().focus().insertTable({ rows: 2, cols: 3, withHeaderRow: true }).run()}>جدول</button>
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}

