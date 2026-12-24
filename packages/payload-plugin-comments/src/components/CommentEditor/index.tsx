"use client";

import { useState, useRef, useImperativeHandle, startTransition, type RefObject } from "react";
import { toast, useAuth, useLocale, useTranslation } from "@payloadcms/ui";
import { useComments } from "../../providers/CommentsProvider";
import { useMentionableUsersQuery } from "../../api/queries/useMentionableUsersQuery";
import { MentionDropdown } from "../MentionDropdown";
import { MentionLabel } from "../MentionLabel";
import { serializeEditor } from "../../utils/comment/serializeEditor";
import { isSelfMention } from "../../utils/mention/isSelfMention";
import { createRoot } from "react-dom/client";
import type { User } from "../../types";
import { FALLBACK_USERNAME } from "../../constants";
import { resolveUsername } from "../../utils/user/resolveUsername";
import { ActionPanel } from "./ActionPanel";
import { Avatar } from "../Avatar";
import { cn } from "../../utils/general/cn";

export interface CommentEditorHandle {
  getValue: () => string;
  clear: () => void;
  focus: () => void;
  insertAt: () => void;
}

interface CommentEditorProps {
  className?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  ref?: RefObject<CommentEditorHandle | null>;
  fieldPath?: string | null;
  documentId?: number;
  collectionSlug?: string;
  globalSlug?: string;
  onSuccessAddComment?: () => void;
  onEnterPress?: () => void;
  onEscapePress?: () => void;
}

export function CommentEditor({
  className,
  disabled,
  autoFocus,
  placeholder: placeholderProp,
  ref,
  fieldPath,
  documentId,
  collectionSlug,
  globalSlug,
  onSuccessAddComment,
  onEnterPress,
  onEscapePress,
}: CommentEditorProps) {
  const { addComment } = useComments();
  const { data: users = [] } = useMentionableUsersQuery();
  const { code: locale } = useLocale();
  const { user } = useAuth();

  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [triggerRange, setTriggerRange] = useState<Range | null>(null);
  const [filteredUsers, setFilteredUsers] = useState<User[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const { usernameFieldPath } = useComments();
  const { t } = useTranslation();

  const editorRef = useRef<HTMLDivElement>(null);
  const editorWrapperRef = useRef<HTMLDivElement>(null);

  const unknownLabel = t("comments:unknownAuthor" as never) ?? FALLBACK_USERNAME;
  const currentUserId = user?.id;
  const placeholder = placeholderProp ?? t("comments:writeComment" as never) ?? "Add a comment";

  // Methods
  const detectMention = () => {
    const sel = window.getSelection();

    if (!sel || !sel.rangeCount) {
      setMentionQuery(null);

      return;
    }

    const range = sel.getRangeAt(0);
    const node = range.startContainer;

    if (node.nodeType !== Node.TEXT_NODE) {
      setMentionQuery(null);

      return;
    }

    const text = node.textContent ?? "";
    const offset = range.startOffset;

    let i = offset - 1;
    while (i >= 0 && text[i] !== " " && text[i] !== "\n") {
      if (text[i] === "@") {
        const query = text.slice(i + 1, offset);
        if (query.includes(" ")) {
          setMentionQuery(null);
          return;
        }

        const atRange = document.createRange();
        atRange.setStart(node, i);
        atRange.setEnd(node, offset);
        setTriggerRange(atRange.cloneRange());
        setMentionQuery(query);
        setFilteredUsers(
          users.filter((u) =>
            resolveUsername(u, usernameFieldPath, unknownLabel)
              .toLowerCase()
              .includes(query.toLowerCase())
          )
        );
        setSelectedIndex(0);

        return;
      }

      i--;
    }

    setMentionQuery(null);
  };

  const insertMention = (mentionedUser: User) => {
    if (!triggerRange || !editorRef.current) return;

    const sel = window.getSelection();
    if (!sel) return;

    sel.removeAllRanges();
    sel.addRange(triggerRange);
    sel.deleteFromDocument();

    const { id: userId } = mentionedUser;

    const mentionLabelContainer = document.createElement("span");
    const mentionLabelContainerRoot = createRoot(mentionLabelContainer);

    mentionLabelContainerRoot.render(
      <MentionLabel
        name={resolveUsername(mentionedUser, usernameFieldPath, unknownLabel)}
        isSelf={isSelfMention(currentUserId, userId)}
      />
    );

    mentionLabelContainer.contentEditable = "false";
    mentionLabelContainer.dataset.mentionId = String(userId);

    const range2 = sel.getRangeAt(0);
    range2.insertNode(mentionLabelContainer);

    const zws = document.createTextNode("\u200b");
    mentionLabelContainer.after(zws);

    const newRange = document.createRange();
    newRange.setStartAfter(zws);
    newRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(newRange);

    setMentionQuery(null);
    setTriggerRange(null);
    editorRef.current?.focus();
  };

  const insertAt = () => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();

    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) {
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(range);
    }

    document.execCommand("insertText", false, "@");
    detectMention();
  };

  const updateEmptyClass = () => {
    const editor = editorRef.current;
    if (!editor) return;

    const isEmpty = editor.innerHTML === "" || editor.innerHTML === "<br>";

    editor.classList.toggle("frcomments-is-empty", isEmpty);
  };

  // Editor API
  const getEditorValue = () => {
    if (!editorRef.current) return "";

    return serializeEditor(editorRef.current).trim();
  };

  const clearEditor = () => {
    setMentionQuery(null);
    setTriggerRange(null);

    if (editorRef.current) {
      editorRef.current.replaceChildren();
      editorRef.current.classList.add("frcomments-is-empty");
    }
  };

  const restoreEditor = (nodes: Node[]) => {
    if (!editorRef.current) return;

    editorRef.current.replaceChildren(...nodes);
    updateEmptyClass();
  };

  const focusEditor = () => {
    editorRef.current?.focus();
  };

  useImperativeHandle(ref, () => ({
    getValue: getEditorValue,
    clear: clearEditor,
    focus: focusEditor,
    insertAt,
  }));

  // Handlers
  const handleAddComment = () => {
    const serialized = getEditorValue();
    if (!serialized) return;

    const draft = [...(editorRef.current?.childNodes ?? [])].map((node) => node.cloneNode(true));

    clearEditor();

    startTransition(async () => {
      const res = await addComment({
        text: serialized,
        fieldPath,
        documentId,
        collectionSlug,
        locale,
        globalSlug,
      });

      if (res.success) {
        onSuccessAddComment?.();

        return;
      }

      restoreEditor(draft);
      toast.error(t("comments:failedToAdd" as never) ?? "Failed to add comment");
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (mentionQuery !== null) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) => (prev + 1) % filteredUsers.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) => (prev - 1 + filteredUsers.length) % filteredUsers.length);
        return;
      }
      if (e.key === "Enter" && filteredUsers.length > 0) {
        e.preventDefault();
        const selectedUser = filteredUsers[selectedIndex];
        if (selectedUser) insertMention(selectedUser);
        return;
      }
      if (e.key === "Escape") {
        e.stopPropagation();
        setMentionQuery(null);
        setTriggerRange(null);
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();

      handleAddComment();
      onEnterPress?.();
    } else if (e.key === "Escape") {
      onEscapePress?.();
    }
  };

  const handleInput = () => {
    detectMention();
    updateEmptyClass();
  };

  return (
    <div className={cn("relative", className)}>
      <div className="flex gap-2.5 items-start">
        <Avatar
          className="shrink-0"
          user={user}
          usernameFieldPath={usernameFieldPath}
          fallbackName={unknownLabel}
        />

        <div
          ref={editorWrapperRef}
          className="relative flex-1 min-w-0 group px-2.5 py-1.5 rounded-(--style-radius-m) border border-(--theme-elevation-150) hover:border-(--theme-elevation-250) focus-within:border-(--theme-elevation-600) bg-(--theme-input-bg,var(--theme-elevation-0)) transition-colors duration-150"
        >
          <div className="relative">
            <div
              className={`
                frcomments-is-empty w-full min-h-5 max-h-32 overflow-y-auto whitespace-pre-wrap wrap-break-word
                text-(--theme-text) text-[13px] outline-none box-border
                [&.frcomments-is-empty]:before:content-[attr(data-placeholder)] [&.frcomments-is-empty]:before:text-(--theme-elevation-450)
                [&.frcomments-is-empty]:before:pointer-events-none [&.frcomments-is-empty]:before:absolute
              `}
              ref={editorRef}
              contentEditable={!disabled}
              autoFocus={autoFocus}
              role="textbox"
              aria-multiline="true"
              aria-label={placeholder}
              data-placeholder={placeholder}
              onInput={handleInput}
              onKeyDown={handleKeyDown}
            />
          </div>

          {mentionQuery !== null && (
            <MentionDropdown
              users={filteredUsers}
              selectedIndex={selectedIndex}
              onSelect={insertMention}
              onClose={() => {
                setMentionQuery(null);
                setTriggerRange(null);
                editorRef.current?.focus();
              }}
              anchorRef={editorWrapperRef}
            />
          )}

          <ActionPanel
            className="hidden group-focus-within:flex"
            onMention={() => insertAt()}
            onAddComment={handleAddComment}
          />
        </div>
      </div>
    </div>
  );
}
