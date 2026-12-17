import { type RefObject, useEffect, useState } from "react";

export function useTextCut(node: RefObject<HTMLElement | null>, text: string): boolean {
  const [cut, setCut] = useState(false);

  useEffect(() => {
    const element = node.current;
    if (!element) return;
    const measure = () => setCut(element.scrollWidth > element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [node, text]);

  return cut;
}
