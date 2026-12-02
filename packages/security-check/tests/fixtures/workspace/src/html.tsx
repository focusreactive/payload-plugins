declare const element: HTMLElement;
declare const html: string;

export const caught = () => <div dangerouslySetInnerHTML={{ __html: html }} />;
export const caughtAssignment = () => {
  element.innerHTML = html;
  element.insertAdjacentHTML("beforeend", html);
};

export const allowed = () => (
  // security-allow raw-html: renders the sanitized output of the guard's escapeHtml
  <div dangerouslySetInnerHTML={{ __html: html }} />
);

export const rejected = () => {
  // security-allow raw-html: tiny
  element.outerHTML = html;
};

export const readOnly = () => element.innerHTML.length;
