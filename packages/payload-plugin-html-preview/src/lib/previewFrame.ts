import { FRAME_SANDBOX } from "./constants.js";

export const previewFrame = (root: ParentNode = document) =>
  root.querySelector<HTMLIFrameElement>("#live-preview-iframe");

// The attribute applies from the frame's next load; the responses carry the same sandbox header for the first one.
export const sandboxFrame = (frame: HTMLIFrameElement) => {
  if (frame.getAttribute("sandbox") !== FRAME_SANDBOX) {
    frame.setAttribute("sandbox", FRAME_SANDBOX);
  }
};

export const showRender = (frame: HTMLIFrameElement, html: string) => {
  sandboxFrame(frame);
  frame.srcdoc = html;
};

export const showSaved = (frame: HTMLIFrameElement) => {
  if (frame.hasAttribute("srcdoc")) {
    frame.removeAttribute("srcdoc");
  }
};
