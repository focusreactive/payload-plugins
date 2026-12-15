import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { RichTextView } from "../../src/components/RichTextView";
import { sanitizeHtml } from "../../src/field/sanitize";

const HOSTILE = [
  "<script>alert(1)</script>",
  '<img src="x" onerror="alert(2)">',
  '<svg onload="alert(3)"><circle /></svg>',
  '<iframe src="https://example.com"></iframe>',
  '<a href="javascript:alert(4)">a</a>',
  '<a href="java&#x09;script&#58;alert(5)">b</a>',
  '<a href="data:text/html,<script>alert(6)</script>">c</a>',
  '<p onclick="alert(7)" style="background:url(javascript:alert(8))">d</p>',
  '<span style="text-decoration: underline; background: url(x)">e</span>',
  "&lt;script&gt;alert(9)&lt;/script&gt;",
].join("");

const SCRIPTABLE =
  /<script|<img|<svg|<iframe|onerror|onload|onclick|javascript:|data:|background/iu;

describe("stored rich text", () => {
  it("renders in the admin without script, handlers or script urls", () => {
    const markup = renderToStaticMarkup(<RichTextView html={HOSTILE} />);

    expect(markup).not.toMatch(SCRIPTABLE);
    expect(markup).toContain("&lt;script&gt;alert(9)&lt;/script&gt;");
    expect(markup).toContain('<span style="text-decoration:underline">e</span>');
  });

  it("is sanitized for the site with the same rules", () => {
    const html = sanitizeHtml(HOSTILE);

    expect(html).not.toMatch(SCRIPTABLE);
    expect(html).toBe(
      '<a>a</a><a>b</a><a>alert(6)"&gt;c</a><p>d</p><span style="text-decoration: underline">e</span>&lt;script&gt;alert(9)&lt;/script&gt;'
    );
  });

  it("keeps what the rich text editor writes", () => {
    const html =
      '<h2>Title</h2><p>One <strong>two</strong> <em>three</em> <code>x</code><br>next</p><ul><li>a</li></ul><blockquote>q</blockquote><hr><p><a href="/about" target="_blank">about</a> &amp; &#39;more&#39; &mdash;</p>';

    expect(sanitizeHtml(html)).toBe(
      '<h2>Title</h2><p>One <strong>two</strong> <em>three</em> <code>x</code><br>next</p><ul><li>a</li></ul><blockquote>q</blockquote><hr><p><a href="/about" target="_blank" rel="noopener noreferrer">about</a> &amp; \'more\' &mdash;</p>'
    );
  });
});
