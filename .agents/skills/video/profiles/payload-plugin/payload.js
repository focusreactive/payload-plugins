(() => {
  const field = (name) => {
    const input = document.querySelector(`#field-${CSS.escape(name)}`);
    return input?.closest(".field-type") || input;
  };

  const rows = () => [...document.querySelectorAll("table tbody tr")];

  const col = (name) => [
    document.querySelector(`#heading-${CSS.escape(name)}`),
    ...document.querySelectorAll(".cell-" + name),
  ];

  Object.assign(window.__d, { field, rows, col });
  return "ok";
})();
