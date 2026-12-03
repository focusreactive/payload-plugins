declare const html: string;

export const allowedInJsxComment = () => (
  <section>
    {/* security-allow raw-html: renders the sanitized output of the guard's escapeHtml */}
    <div dangerouslySetInnerHTML={{ __html: html }} />
  </section>
);

export const allowedInMultiLineJsxComment = () => (
  <section>
    {/*
      security-allow raw-html: renders the sanitized output of the guard's escapeHtml
    */}
    <div dangerouslySetInnerHTML={{ __html: html }} />
  </section>
);

export const caughtUnderJsxText = () => (
  <section>
    // security-allow raw-html: this line is JSX text on the page, not a comment
    <div dangerouslySetInnerHTML={{ __html: html }} />
  </section>
);

export const allowedAfterLineSeparator = () => (
  <section>
    <p>one two</p>
    {/* security-allow raw-html: renders the sanitized output of the guard's escapeHtml */}
    <div dangerouslySetInnerHTML={{ __html: html }} />
  </section>
);
