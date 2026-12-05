import {
  BOLD,
  CODE,
  ITALIC,
  UNDERLINE,
  doc,
  heading,
  li,
  link,
  list,
  para,
  quote,
  txt,
} from "./lexical";

/** One document exercising every container: group, collapsible, row, tabs, array, block in block in block. */
export const deepNestSample = {
  title: "Deep nest sample (en)",
  layout: [
    {
      blockType: "deepNest",
      // group → collapsible → row (heading/subheading) + richText (intro)
      panel: {
        heading: "Panel heading (en)",
        subheading: "Panel subheading, a textarea inside group → collapsible → row (en).",
        intro: doc(
          heading("h3", "Panel intro (en)"),
          para(
            txt("Group → collapsible rich text with "),
            txt("bold", BOLD),
            txt(", "),
            txt("italic", ITALIC),
            txt(" and a "),
            link("link", "https://payloadcms.com"),
            txt(" (en).")
          ),
          list(
            "bullet",
            "First intro point (en)",
            list("bullet", "Nested bullet A (en)", "Nested bullet B (en)"),
            "Second intro point (en)"
          ),
          list("number", "Ordered one (en)", "Ordered two (en)")
        ),
      },
      // named tab
      meta: {
        seoTitle: "SEO title from the named Meta tab (en)",
        seoDescription: "SEO description textarea from the named Meta tab (en).",
      },
      // unnamed (transparent) tab
      body: doc(
        heading("h2", "Body heading (en)"),
        para(
          txt("Unnamed-tab rich text, transparent in the path. Inline "),
          txt("code", CODE),
          txt(" and "),
          txt("underline", UNDERLINE),
          txt(" (en).")
        ),
        heading("h3", "A subsection (en)"),
        quote(txt("A blockquote with "), txt("emphasis", ITALIC), txt(" inside (en).")),
        list(
          "number",
          "Step one (en)",
          li(txt("Step two with a "), link("link", "https://payloadcms.com"), txt(" (en)"))
        )
      ),
      // array, with a collapsible inside each row wrapping the richText
      items: [
        {
          label: "Item one label (en)",
          richBody: doc(
            heading("h3", "Item one body (en)"),
            para(txt("Array → collapsible rich text (en).")),
            list(
              "bullet",
              "Point A (en)",
              list("bullet", "Sub-point A1 (en)", "Sub-point A2 (en)"),
              "Point B (en)"
            )
          ),
        },
        {
          label: "Item two label (en)",
          richBody: doc(
            para(
              txt("Item two body with "),
              txt("bold", BOLD),
              txt(" and "),
              txt("italic", ITALIC),
              txt(" (en).")
            ),
            quote("A short quote in item two (en).")
          ),
        },
      ],
      // nested blocks (block-in-block) → and leaves (block→block→block)
      nested: [
        {
          blockType: "inner",
          innerText: "Inner text — one block deep (en)",
          innerNote: "Inner note textarea — one block deep (en).",
          innerRich: doc(
            heading("h3", "Inner rich (en)"),
            para(
              txt("Block-in-block rich text (en) with a "),
              link("link", "https://payloadcms.com"),
              txt(".")
            ),
            list("number", "Inner step one (en)", "Inner step two (en)")
          ),
          leaves: [
            {
              blockType: "leaf",
              deepText: "Deep text — three blocks deep (en)",
              // The hardest data-aware case: structurally complex rich text three blocks deep —
              // headings, mixed inline formatting, a nested list with a link, and a blockquote.
              deepRich: doc(
                heading("h2", "Deep heading (en)"),
                para(
                  txt("Three blocks deep: "),
                  txt("bold", BOLD),
                  txt(", "),
                  txt("italic", ITALIC),
                  txt(", "),
                  txt("code", CODE),
                  txt(" (en).")
                ),
                heading("h3", "Nested list (en)"),
                list(
                  "bullet",
                  "Deep bullet one (en)",
                  list("bullet", "Deep nested A (en)", "Deep nested B (en)"),
                  li(
                    txt("Deep bullet with "),
                    link("a link", "https://payloadcms.com"),
                    txt(" (en)")
                  )
                ),
                quote(txt("A deep blockquote with "), txt("emphasis", ITALIC), txt(" (en).")),
                para(txt("Closing paragraph at the deepest path (en)."))
              ),
            },
          ],
        },
      ],
    },
  ],
};
