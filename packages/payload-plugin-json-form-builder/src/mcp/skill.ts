const TOOL = "json-form-builder";

export const JSON_FORM_SKILL = {
  description:
    "JSON forms in json fields: build a form definition, check it, and save it with the collection's own tools.",
  body: `# JSON form builder

Use this when a document has a json field that the admin draws as a form (text, numbers, uploads, groups, lists), and the user wants to build that form or fill it in.

## How it works

- The field holds a list of nodes. Each node has a \`type\` and usually a \`name\` and a \`value\`.
- The shape of the form and its values live together in that one value. The site receives only the values, by name.
- Changing the shape (adding, renaming or removing nodes, changing kinds and settings) needs the build right. Changing values of nodes that are not \`readOnly\` does not. The server answers 403 "Only a user who may build forms can change this form" when the user may not.

## Node format

Kinds: \`text\`, \`textarea\`, \`richText\`, \`number\`, \`date\`, \`checkbox\`, \`select\`, \`radio\`, \`upload\`, \`group\`, \`collapsible\`, \`tabs\`, \`tab\`, \`array\`.

- Every node: \`type\`, \`name\` (unique among its siblings), and optional \`label\`, \`description\`, \`required\`, \`readOnly\`, \`hidden\`, \`showIf\` (\`{ field, equals }\` or \`{ field, notEquals }\`, naming a sibling).
- A field (\`text\` to \`radio\`): \`value\`. \`select\` and \`radio\` need a non-empty \`options\` list of strings. \`number\` takes \`min\` and \`max\`. \`date\` takes \`time\`.
- \`group\`, \`collapsible\`, \`tabs\`: \`fields\`, a list of nodes. \`tabs\` holds only \`tab\` nodes.
- \`array\`: \`fields\` (the row template), \`rows\` (a list of rows, each a list of nodes shaped like the template), \`minRows\`, \`maxRows\`.
- A value: \`checkbox\` true or false; \`number\` a number or null; \`date\` an ISO string or null; \`richText\` an HTML string (formatting, headings, lists, quotes, links; at most 100,000 characters, and anything else is removed); \`upload\` the url of a file in the media collection.
- \`shape\` names a field set the CMS offers: call \`${TOOL}_listShapes\`. A node with \`shape\` takes its fields from the set.

## Build or change a form

1. Read the document with the collection's find or get tool. Keep its json field value.
2. Change the list. Keep every node you do not mean to change exactly as it is, with its values.
3. Call \`${TOOL}_validateForm\` with \`{ form }\`. It needs the build right: without it the tool is refused, so skip it for a user who may not build forms. It answers \`{ valid, structureErrors, valueProblems }\`. Fix every entry and call it again until \`valid\` is true.
4. Save with the collection's update tool (or the global's), sending the whole json field value. There is no plugin tool for saving.

## Fill in values

Set \`value\` on the nodes you mean to fill, in the same list, and save it with the collection's or global's update tool, without \`${TOOL}_validateForm\`. Validation is for people with the build right who change the shape of the form. For a list, add a row by copying an existing row or the template and changing its values.

## Rules

- Removing or renaming a node removes its stored value from the page. Ask the user before you do that on a document that is published.
- Never change \`readOnly\` or \`required\` settings the user did not ask about.
- Do not write rich text that came from outside the CMS without the user's approval.
- \`{ "error": "Forbidden" }\` means the user may not do this: tell the user and do not retry. A 403 on save means the same for building.
- Finish with the document, the field name, and which nodes you added, changed or removed.
`,
};
