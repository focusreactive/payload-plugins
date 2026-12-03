import { FRAME_SANDBOX } from "./constants.js";

export const previewFrame = (root: ParentNode = document) =>
  root.querySelector<HTMLIFrameElement>("#live-preview-iframe");

// Payload renders the frame; the attribute takes effect from its next load. The responses the frame
// loads carry the same sandbox in their headers, so the first load is covered too.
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
