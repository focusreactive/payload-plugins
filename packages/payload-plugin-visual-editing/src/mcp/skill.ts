import { PLUGIN_NAME } from "../server/guarded";

const tool = (name: string) => `${PLUGIN_NAME}_${name}`;

export const VISUAL_EDITING_SKILL = {
  description:
    "Visual editing: get a document's admin and preview links, change one field or the rows of a blocks or array field in the latest draft.",
  body: `# Visual editing

Use this when the user wants to open a page in the admin or its preview, or to make a small change to one field or to the rows of a layout, as an editor does by clicking on the page.

## How it works

- Edits go into the latest **draft** of a document. They never publish.
- Only collections and globals with drafts (\`versions.drafts\`) take them.
- The tools run with the user's own rights: reading, updating the document and updating the field.
- A field is addressed by a **key**: the field names from the top, joined with \`.\`, where a row of a blocks or array field is its \`id\`, never its index. For example \`title\`, \`seo.description\` or \`layout.<row id>.heading\`.
- With several locales, pass \`locale\` to every tool.
- A document is \`{ kind, collectionSlug, docId }\`. A global has no \`docId\`.
- The editing tools exist only when the project turned on inline editing. When they are missing, change fields with the collection's update tool.

## Get the links

Call \`${tool("getPreviewUrl")}\` with the document. It answers \`{ editUrl, previewUrl }\`. \`previewUrl\` is null when the project has no live preview for it. Give the links to the user. They open only for a user signed in to the admin.

## Change one field

1. Read the document with the collection's get tool and note the ids of the rows around the field.
2. Call \`${tool("editField")}\` with \`{ kind, collectionSlug, docId, key, value, base, locale }\`, where \`base\` is the current value of the field that you read in step 1. It answers \`{ saved: true, autosave, value }\`. When the field changed since you read it, the tool refuses and saves nothing: read again, and ask the user if the new text matters.
3. \`value\` is the new text. For an upload field it is the id of a media document the user may read.

It edits text, textarea and upload fields. For rich text, relationships, numbers, selects and anything else, use the collection's update tool.

## Change rows

The two row tools exist only when the project did not turn row operations off. When they are missing, change rows with the collection's update tool.

1. Call \`${tool("getRows")}\` with \`{ kind, collectionSlug, docId, path, locale }\`, where \`path\` is the blocks or array field (\`layout\`, or \`layout.<row id>.items\` for a list inside a row). It answers \`options\`: \`rowIds\` (the current order), \`blocks\` (what can be added), \`canUpdate\`, \`isSortable\`, \`minRows\`, \`maxRows\`, \`hidableRowIds\`, \`hiddenRowIds\`.
2. Call \`${tool("changeRows")}\` with the same arguments plus \`base\` (the \`rowIds\` you just read) and one \`operation\`:
   - \`{ type: "move", rowId, by: 1 or -1 }\`, one place down or up.
   - \`{ type: "duplicate", rowId }\`.
   - \`{ type: "remove", rowId }\`. The answer has a \`restoreToken\`.
   - \`{ type: "restore", token }\` puts a removed row back. The token works once and expires after a few minutes.
   - \`{ type: "setVisibility", rowId, hidden }\`, only for rows in \`hidableRowIds\`.
   - \`{ type: "add", beside: <row id or null>, side: "before" or "after", blockType }\`. \`blockType\` is a slug from \`blocks\` and is needed for a blocks field. A new row holds only default values: fill it in with \`${tool("editField")}\`, using its id from the answer's \`newRowId\`.
3. The answer has the new \`rowIds\`. Do one operation, then read again before the next: another editor may have changed the rows, and then the tool refuses.

## Rules

- Nothing here publishes. Tell the user the change is in the draft and that someone must publish it.
- Ask the user before you remove rows or overwrite text they wrote.
- \`{ "error": "Forbidden" }\` means the user may not do this, \`{ "error": "Not found" }\` that they cannot see the document: tell the user and do not retry. A message that the field changed means read again and retry once.
- Never guess keys or ids: read the document first.
- Finish with the document, the keys or row ids you changed, and the links.
`,
};
