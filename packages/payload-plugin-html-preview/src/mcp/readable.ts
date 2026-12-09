const MAX_PASSES = 10;

interface Block {
  open: string;
  close: string;
  word: boolean;
}

const BLOCKS: Block[] = [
  { open: "<!--", close: "-->", word: false },
  { open: "<script", close: "</script", word: true },
  { open: "<style", close: "</style", word: true },
];

const at = (text: string, index: number, token: string) =>
  text.slice(index, index + token.length).toLowerCase() === token;

const blockAt = (html: string, index: number) =>
  BLOCKS.find(
    (block) =>
      at(html, index, block.open) &&
      !(block.word && /\w/u.test(html.charAt(index + block.open.length)))
  );

const endOfBlock = (html: string, start: number, block: Block) => {
  if (!block.word) {
    const end = html.indexOf(block.close, start + block.open.length);
    return end === -1 ? -1 : end + block.close.length;
  }
  let cursor = start + block.open.length;
  while (cursor !== -1) {
    cursor = html.indexOf("</", cursor);
    if (cursor !== -1 && at(html, cursor, block.close)) {
      const end = html.indexOf(">", cursor);
      return end === -1 ? -1 : end + 1;
    }
    cursor = cursor === -1 ? -1 : cursor + 2;
  }
  return -1;
};

const withoutBlocks = (html: string) => {
  const unclosed = new Set<Block>();
  let kept = "";
  let position = 0;
  let open = html.indexOf("<", position);
  while (open !== -1) {
    const block = blockAt(html, open);
    const end = block && !unclosed.has(block) ? endOfBlock(html, open, block) : -1;
    if (block && end === -1) {
      unclosed.add(block);
    }
    if (end === -1) {
      open = html.indexOf("<", open + 1);
      continue;
    }
    kept += html.slice(position, open);
    position = end;
    open = html.indexOf("<", position);
  }
  return kept + html.slice(position);
};

const firstOpener = (html: string) => {
  let open = html.indexOf("<");
  while (open !== -1 && !blockAt(html, open)) {
    open = html.indexOf("<", open + 1);
  }
  return open;
};

export const readable = (html: string) => {
  let current = html;
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const next = withoutBlocks(current);
    if (next === current) {
      break;
    }
    current = next;
  }
  const leftover = firstOpener(current);
  const text = leftover === -1 ? current : current.slice(0, leftover);
  return text.replaceAll(/\n\s*\n+/gu, "\n");
};
