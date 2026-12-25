import { ICONS } from "./constants";

export type KitIcon = keyof typeof import("./icons");

export const kitIcon = (name: KitIcon): string => `${ICONS}#${name}`;
