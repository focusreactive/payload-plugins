export const caughtBracket = (element, html) => {
  element["innerHTML"] = html;
};
export const caughtInsert = (element, html) => element["insertAdjacentHTML"]("beforeend", html);
