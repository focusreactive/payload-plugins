const VIEWPORT_MARGIN_PX = 8;

export const TOOLBAR_STYLE = `
  :host {
    all: initial;
    position: fixed;
    top: 0;
    left: 0;
    z-index: 2147483647;
    width: 0;
    height: 0;
    --ve-surface: rgb(255, 255, 255);
    --ve-hover: rgb(235, 235, 235);
    --ve-active: rgb(221, 221, 221);
    --ve-border: rgb(221, 221, 221);
    --ve-icon: rgb(101, 101, 101);
    --ve-text: rgb(47, 47, 47);
    --ve-strong-text: rgb(20, 20, 20);
    --ve-link: rgb(17, 76, 105);
    --ve-danger: rgb(218, 75, 72);
    --ve-focus: var(--ve-accent, #7c3aed);
    --ve-shadow: 0 1px 2px 1px rgba(0, 0, 0, 0.05), 0 4px 8px rgba(0, 0, 0, 0.1);
  }
  @media (prefers-color-scheme: dark) {
    :host {
      --ve-surface: rgb(20, 20, 20);
      --ve-hover: rgb(47, 47, 47);
      --ve-active: rgb(60, 60, 60);
      --ve-border: rgb(60, 60, 60);
      --ve-icon: rgb(181, 181, 181);
      --ve-text: rgb(235, 235, 235);
      --ve-strong-text: rgb(255, 255, 255);
      --ve-link: rgb(125, 204, 248);
      --ve-shadow: 0 1px 2px 1px rgba(0, 0, 0, 0.1), 0 4px 16px rgba(0, 0, 0, 0.2), 0 -4px 8px rgba(0, 0, 0, 0.1);
    }
  }
  [hidden] {
    display: none !important;
  }
  .inline-toolbar, .link-editor {
    position: fixed;
    top: 0;
    left: 0;
    box-sizing: border-box;
    max-width: calc(100vw - ${2 * VIEWPORT_MARGIN_PX}px);
    background: var(--ve-surface);
    border: 1px solid var(--ve-border);
    border-radius: 4px;
    box-shadow: var(--ve-shadow);
    color: var(--ve-text);
    font: 400 13px/20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    will-change: transform;
  }
  .inline-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    padding: 4px;
  }
  .caret {
    position: absolute;
    top: 100%;
    left: var(--ve-caret-left, 50%);
    transform: translateX(-50%);
    border: 8px solid transparent;
    border-top-color: var(--ve-surface);
    pointer-events: none;
  }
  .inline-toolbar[data-below] .caret {
    top: auto;
    bottom: 100%;
    border-top-color: transparent;
    border-bottom-color: var(--ve-surface);
  }
  .group {
    position: relative;
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .divider {
    width: 1px;
    height: 15px;
    margin: 0 6.25px;
    background: var(--ve-border);
  }
  svg {
    display: block;
    flex: none;
    width: 20px;
    height: 20px;
    color: var(--ve-icon);
  }
  button {
    appearance: none;
    box-sizing: border-box;
    margin: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button:focus-visible, input:focus-visible {
    outline: 2px solid var(--ve-focus);
    outline-offset: 1px;
  }
  .button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border-radius: 4px;
    transition: background-color 0.15s cubic-bezier(0, 0.2, 0.2, 1);
  }
  .button:hover, .dropdown:hover, .dropdown[aria-expanded="true"] {
    background: var(--ve-hover);
  }
  .button[aria-pressed="true"] {
    background: var(--ve-active);
  }
  .button[aria-pressed="true"] svg {
    color: var(--ve-text);
  }
  .dropdown {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 30px;
    padding: 0 8px 0 6px;
    border-radius: 4px;
    white-space: nowrap;
  }
  .dropdown-label {
    padding-inline: 4px 8px;
    color: var(--ve-icon);
  }
  .dropdown-caret {
    position: relative;
    width: 8px;
    height: 8px;
  }
  .dropdown-caret::after {
    content: "";
    position: absolute;
    top: 1px;
    left: 2px;
    width: 4px;
    height: 4px;
    border: solid var(--ve-icon);
    border-width: 0 1px 1px 0;
    transform: rotate(45deg);
  }
  .dropdown[aria-expanded="true"] .dropdown-caret::after {
    top: 3px;
    transform: rotate(-135deg);
  }
  .dropdown-items {
    position: absolute;
    left: 0;
    bottom: calc(100% + 9px);
    z-index: 1;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    min-width: 160px;
    max-width: 220px;
    overflow-y: auto;
    padding: 4px;
    background: var(--ve-surface);
    border: 1px solid var(--ve-border);
    border-radius: 4px;
    box-shadow: 0 4px 8px -3px rgba(0, 0, 0, 0.1), var(--ve-shadow);
  }
  .dropdown-items[data-below] {
    top: calc(100% + 9px);
    bottom: auto;
  }
  .dropdown-item {
    display: flex;
    align-items: center;
    gap: 6.25px;
    flex-shrink: 0;
    width: 100%;
    height: 30px;
    padding: 0 6.25px;
    border-radius: 4px;
    color: var(--ve-strong-text);
    text-align: left;
    white-space: nowrap;
    transition: background-color 0.15s cubic-bezier(0, 0.2, 0.2, 1);
  }
  .dropdown-item .text {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dropdown-item:hover, .dropdown-item:focus-visible, .dropdown-item[aria-checked="true"] {
    background: var(--ve-hover);
  }
  .link-editor {
    padding: 4px 4px 4px 12px;
  }
  .link-preview {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .new-tab {
    margin-right: 5px;
  }
  .address {
    display: block;
    max-width: 260px;
    margin-right: 8px;
    overflow: hidden;
    color: var(--ve-link);
    text-decoration: underline;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .link-form {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
    width: 300px;
    max-width: 100%;
    margin: 0;
    padding: 4px 4px 4px 0;
  }
  .link-form input[type="text"] {
    box-sizing: border-box;
    width: 100%;
    height: 30px;
    margin: 0;
    padding: 0 8px;
    background: var(--ve-surface);
    border: 1px solid var(--ve-border);
    border-radius: 4px;
    color: var(--ve-text);
    font: inherit;
  }
  .link-form input[aria-invalid="true"] {
    border-color: var(--ve-danger);
  }
  .choice {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    cursor: pointer;
  }
  .choice input {
    margin: 0;
    accent-color: var(--ve-focus);
  }
  .save {
    height: 30px;
    padding: 0 12px;
    background: var(--ve-text);
    border-radius: 4px;
    color: var(--ve-surface);
  }
  [role="alert"] {
    width: 100%;
    margin: 0;
    color: var(--ve-danger);
    line-height: 1.3;
    white-space: normal;
  }
`;
