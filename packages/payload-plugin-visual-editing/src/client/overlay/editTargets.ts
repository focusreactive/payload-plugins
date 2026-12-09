import { type Translate, translateEnglish } from "../../translations/translate.js";
import type { ActionOf, OwnerOf } from "./editBadge.js";
import type { FieldMatch, FieldTracker } from "./fieldTracker.js";
import type { TargetMark } from "./constants.js";
import type { Marker } from "./markerExtractor.js";
import type { Measure, Point, TargetGeometry } from "./targetGeometry.js";
import type { TargetConfig, TargetRegistryCtx } from "./targetRegistry.js";
import type { VeDocument } from "../../shared/protocol.js";

import { DATA_VE_PATH_ATTR } from "../../shared/protocol.js";
import { hasMarker } from "../../shared/stegaText.js";
import { documentAddressOf, veDocumentOf } from "../../shared/veDocument.js";
import {
  CURSOR_STYLE,
  CURSOR_STYLE_ID,
  DATA_VE_MARK_ATTR,
  DATA_VE_MODE_ATTR,
  LABEL_CLASS,
} from "./constants.js";
import { createEditBadge } from "./editBadge.js";
import { createFrameLayer } from "./frameLayer.js";
import {
  geometryOncePerFrame,
  grownBy,
  hasArea,
  holds,
  isOfTheOverlay,
  liveMeasure,
  measureTargets,
  pointOf,
} from "./targetGeometry.js";
import { createHoverController } from "./hoverController.js";
import { groupNodesByPath, readMarkerFromAttrs } from "./markerExtractor.js";
import { createTargetRegistry } from "./targetRegistry.js";
import { findTargetAncestor, pickTargetForGroup, shownOncePerFrame } from "./targetSelector.js";
import { createTargetsAtPoint } from "./targetsAtPoint.js";

export const CLICK_LEFT_TO_THE_PAGE = "page";

export type ClickTaken = boolean | typeof CLICK_LEFT_TO_THE_PAGE;

export type EditTargetsCtx = TargetRegistryCtx & {
  mode: "always" | "hover";
  t?: Translate;
  editInPlace?: (target: HTMLElement, event: MouseEvent, openField: () => void) => ClickTaken;
  actionOf?: ActionOf;
  ownerOf?: OwnerOf;
  isReadOnly?: (document: VeDocument) => boolean;
  onDocumentsAnswered?: (listener: () => void) => () => void;
  markOf?: (target: HTMLElement, config: TargetConfig) => TargetMark;
  marksChanged?: (listener: () => void) => () => void;
};

const isPlainPrimaryClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

const isActivatedByTheKeyboard = (event: MouseEvent) => event.detail === 0;

const hasTextSelection = () => document.getSelection()?.isCollapsed === false;

const INTERACTIVE = [
  "a",
  "audio",
  "button",
  "input",
  "label",
  "select",
  "summary",
  "textarea",
  "video",
  "[contenteditable]",
  "[role=button]",
  "[role=link]",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

const TEXT_HIT_MARGIN_PX = 4;

const elementOf = (event: MouseEvent): Element | null =>
  event.target instanceof Element ? event.target : null;

const isRepeatedClick = (event: MouseEvent) => event.detail > 1;

const addressesSameField = (bound: TargetConfig, marker: Marker) =>
  bound.path === marker.path &&
  bound.key === marker.key &&
  bound.locale === marker.locale &&
  bound.documentAddress === documentAddressOf(marker);

const pathWrappersIn = (root: Element): HTMLElement[] => {
  const wrappers = Array.from(root.querySelectorAll<HTMLElement>(`[${DATA_VE_PATH_ATTR}]`));
  return root.matches(`[${DATA_VE_PATH_ATTR}]`) ? [root as HTMLElement, ...wrappers] : wrappers;
};

const removeLabelsLeftBySkippedCleanup = () => {
  for (const leftover of Array.from(document.querySelectorAll<HTMLElement>(`.${LABEL_CLASS}`))) {
    leftover.remove();
  }
};

export const TARGET_REGISTERED_WITHIN_MS = 50;

export const TARGET_REPLACED_WITHIN_MS = 300;

type ReleasedTarget = { config: TargetConfig; at: number };

const isSameField = (one: TargetConfig, other: TargetConfig): boolean =>
  one.documentAddress === other.documentAddress &&
  one.key === other.key &&
  one.path === other.path &&
  one.locale === other.locale;

const showsAMarkerOfItsOwn = (element: Element): boolean =>
  [...element.childNodes].some(
    (node) => node.nodeType === Node.TEXT_NODE && hasMarker(node.textContent ?? "")
  );

export function createEditTargets(
  main: HTMLElement,
  tracker: FieldTracker,
  getCtx: () => EditTargetsCtx,
  measure: Measure = liveMeasure
): () => void {
  removeLabelsLeftBySkippedCleanup();

  const registry = createTargetRegistry();
  const markOfTarget = (target: HTMLElement): TargetMark => {
    const config = registry.get(target);
    return (config && getCtx().markOf?.(target, config)) ?? "inline";
  };
  const badge = createEditBadge(
    (document) => getCtx().ownerOf?.(document) ?? null,
    measure,
    (key, vars) => (getCtx().t ?? translateEnglish)(key, vars)
  );
  const textsOfTargets = new WeakMap<HTMLElement, readonly Text[]>();
  const measureNow = () => measureTargets(main, measure);
  const isShown = (target: HTMLElement): boolean => {
    const texts = textsOfTargets.get(target);
    if (texts === undefined) return true;
    const geometry = measureNow();
    return texts.some((text) => geometry.isDrawnText(text, target, main));
  };
  const textHitAreaOf = (target: HTMLElement, geometry: TargetGeometry): DOMRect[] =>
    geometry
      .shownTextRectsOf(target, textsOfTargets.get(target) ?? [])
      .map((rect) => grownBy(TEXT_HIT_MARGIN_PX, rect));
  const hitAreaOf = (target: HTMLElement, geometry: TargetGeometry): readonly DOMRect[] => {
    const textArea = textHitAreaOf(target, geometry);
    const area = textArea.length > 0 ? textArea : [geometry.boxOf(target)];
    return area.flatMap((rect) => {
      if (!hasArea(rect)) return [rect];
      const visible = geometry.visibleAreaOf(rect, target);
      return hasArea(visible) ? [visible] : [];
    });
  };

  const isShownInThisFrame = shownOncePerFrame(isShown);
  const geometryOfTheFrame = geometryOncePerFrame(measureNow);
  const targetsAtPoint = createTargetsAtPoint(
    registry.targets,
    isShownInThisFrame,
    hitAreaOf,
    geometryOfTheFrame
  );
  const pointedTarget = (
    target: HTMLElement,
    point: Point,
    geometry: TargetGeometry
  ): HTMLElement => {
    const textArea = textHitAreaOf(target, geometry);
    if (textArea.length === 0 || textArea.some((rect) => holds(rect, point))) return target;
    const beneath = targetsAtPoint.innermostAt(point);
    return beneath && !beneath.contains(target) ? beneath : target;
  };
  const hover = createHoverController(
    badge,
    registry,
    (target) => getCtx().actionOf?.(target) ?? null,
    isShown,
    (target, at) => pointedTarget(target, at, measureNow()),
    measure,
    markOfTarget
  );
  const frames =
    getCtx().mode === "always"
      ? createFrameLayer(main, isShownInThisFrame, measure, markOfTarget)
      : null;
  const wrapperTargets = new Set<HTMLElement>();

  const targetBeneath = (element: Element, point: Point): HTMLElement | null => {
    if (element.closest(INTERACTIVE)) return null;
    const target = targetsAtPoint.innermostAt(point);
    return target && geometryOfTheFrame().isPassedThrough(element, target, point) ? target : null;
  };

  const targetInFrame = (point: Point, geometry: TargetGeometry): HTMLElement | null => {
    const inFrame = registry.targets().filter((target) => {
      if (!isShown(target)) return false;
      return holds(geometry.visibleAreaOf(geometry.boxOf(target), target), point);
    });
    return (
      inFrame.find(
        (target) => !inFrame.some((other) => other !== target && target.contains(other))
      ) ?? null
    );
  };

  const hoveredTarget = (
    element: Element,
    point: Point,
    geometry: TargetGeometry
  ): HTMLElement | null => {
    const ancestor = findTargetAncestor(element, isShown);
    if (ancestor) return pointedTarget(ancestor, point, geometry);
    const control = element.closest(INTERACTIVE);
    if (!control) return targetBeneath(element, point);
    if (geometryOfTheFrame().drawsAt(control, point)) return null;
    return targetsAtPoint.innermostAt(point) ?? targetInFrame(point, geometry);
  };

  const targetUnder = (event: MouseEvent, geometry: TargetGeometry): HTMLElement | null => {
    const element = elementOf(event);
    if (!element || isOfTheOverlay(element)) return null;
    return hoveredTarget(element, pointOf(event), geometry);
  };

  const hoverTargetBeneath = (event: MouseEvent) => {
    const element = elementOf(event);
    if (!element) return;
    if (isOfTheOverlay(element)) {
      hover.pointAtLayer(element);
      return;
    }
    const point = pointOf(event);
    hover.point(hoveredTarget(element, point, measureNow()), point);
  };

  const stampMark = (target: HTMLElement) => {
    target.setAttribute(DATA_VE_MARK_ATTR, markOfTarget(target));
  };

  const registerTarget = (target: HTMLElement, marker: Marker) => {
    if (getCtx().isReadOnly?.(veDocumentOf(marker))) return;
    const existing = registry.get(target);
    if (existing && addressesSameField(existing, marker)) return;
    registry.upsert(target, marker, getCtx());
    stampMark(target);
    if (existing) {
      hover.refresh(target);
    } else {
      hover.attach(target);
      frames?.add(target);
    }
  };

  let releasedTargets: ReleasedTarget[] = [];

  const releasedLately = (): ReleasedTarget[] => {
    const since = Date.now() - TARGET_REPLACED_WITHIN_MS;
    releasedTargets = releasedTargets.filter(({ at }) => at >= since);
    return releasedTargets;
  };

  const releaseTarget = (target: HTMLElement) => {
    const config = registry.get(target);
    if (config) releasedTargets = [...releasedLately(), { at: Date.now(), config }];
    target.removeAttribute(DATA_VE_MARK_ATTR);
    hover.detach(target);
    frames?.remove(target);
    registry.remove(target);
    wrapperTargets.delete(target);
  };

  const releaseWrappersWithoutMarkerIn = (root: Element) => {
    for (const wrapper of wrapperTargets) {
      if (root.contains(wrapper) && readMarkerFromAttrs(wrapper) === null) releaseTarget(wrapper);
    }
  };

  const registerTargetsIn = (root: Element, matches: readonly FieldMatch[]) => {
    releaseWrappersWithoutMarkerIn(root);

    const fieldMatches = matches.filter(({ richText }) => richText === undefined);
    for (const { nodes, ctx: marker } of groupNodesByPath(fieldMatches)) {
      const target = pickTargetForGroup(nodes, main);
      if (!(target instanceof HTMLElement)) continue;
      textsOfTargets.set(target, nodes);
      registerTarget(target, marker);
    }

    for (const wrapper of pathWrappersIn(root)) {
      const marker = readMarkerFromAttrs(wrapper);
      if (!marker) continue;
      registerTarget(wrapper, marker);
      wrapperTargets.add(wrapper);
    }
  };

  const releaseTargetsThatLeft = () => {
    for (const target of registry.targets()) {
      if (!main.contains(target)) releaseTarget(target);
    }
  };

  const stopTracking = tracker.subscribe({
    onContentRemoved: releaseTargetsThatLeft,
    onFields: registerTargetsIn,
  });

  const isAwaitedBy = (clicked: Element): ((target: HTMLElement) => boolean) | null => {
    const marked = clicked.closest(`[${DATA_VE_PATH_ATTR}]`);
    const unregistered = [clicked, marked].filter(
      (element): element is HTMLElement =>
        element instanceof HTMLElement &&
        registry.get(element) === undefined &&
        (element === marked || showsAMarkerOfItsOwn(element))
    );
    const replaced = releasedLately().map(({ config }) => config);
    if (unregistered.length === 0 && replaced.length === 0) return null;
    return (target) => {
      const config = registry.get(target);
      if (!config) return false;
      return (
        unregistered.some((element) => target.contains(element)) ||
        replaced.some((released) => isSameField(released, config))
      );
    };
  };

  const editOnceRegistered = (event: MouseEvent, clicked: Element) => {
    const isAwaited = isAwaitedBy(clicked);
    if (!isAwaited) return;
    setTimeout(() => {
      const geometry = measureNow();
      const target = targetUnder(event, geometry);
      const config = target ? registry.get(target) : undefined;
      if (!target || !config || !isAwaited(target) || geometry.isClippedAway(target)) return;
      getCtx().editInPlace?.(target, event, () => config.clickHandler(event));
    }, TARGET_REGISTERED_WITHIN_MS);
  };
  const releaseTargetsOfReadOnlyDocuments = () => {
    for (const target of registry.targets()) {
      const config = registry.get(target);
      if (config && getCtx().isReadOnly?.(config.document)) releaseTarget(target);
    }
  };
  const stopWatchingDocuments = getCtx().onDocumentsAnswered?.(releaseTargetsOfReadOnlyDocuments);

  const openFieldOnTargetClick = (event: MouseEvent) => {
    if (!isPlainPrimaryClick(event) || isActivatedByTheKeyboard(event)) return;
    const geometry = measureNow();
    const target = targetUnder(event, geometry);
    const config = target ? registry.get(target) : undefined;
    const isHitByTheBrowser = event.target instanceof Node && target?.contains(event.target);
    if (!target || !config) {
      if (event.target instanceof Element && main.contains(event.target)) {
        editOnceRegistered(event, event.target);
      }
      return;
    }
    if (!isHitByTheBrowser && geometry.isClippedAway(target)) return;
    const taken = getCtx().editInPlace?.(target, event, () => config.clickHandler(event));
    if (taken === CLICK_LEFT_TO_THE_PAGE) return;
    if (taken) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (isRepeatedClick(event)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (hasTextSelection()) return;
    event.stopPropagation();
    config.clickHandler(event);
  };
  const keepLinkFromNavigating = (event: MouseEvent) => {
    if (!isPlainPrimaryClick(event)) return;
    const element = elementOf(event);
    if (!element || isOfTheOverlay(element) || !element.closest("a[href]")) return;
    event.preventDefault();
  };
  const cursorStyle = document.createElement("style");
  cursorStyle.id = CURSOR_STYLE_ID;
  cursorStyle.textContent = CURSOR_STYLE;
  document.head.append(cursorStyle);
  document.documentElement.setAttribute(DATA_VE_MODE_ATTR, getCtx().mode);
  const stopFollowingMarks =
    getCtx().marksChanged?.(() => {
      for (const target of registry.targets()) stampMark(target);
      frames?.refresh();
      for (const target of registry.targets()) hover.refresh(target);
    }) ?? (() => undefined);
  main.addEventListener("click", keepLinkFromNavigating, true);
  main.addEventListener("click", openFieldOnTargetClick, true);
  main.addEventListener("pointermove", hoverTargetBeneath, true);

  return () => {
    main.removeEventListener("click", keepLinkFromNavigating, true);
    main.removeEventListener("click", openFieldOnTargetClick, true);
    main.removeEventListener("pointermove", hoverTargetBeneath, true);
    stopFollowingMarks();
    cursorStyle.remove();
    document.documentElement.removeAttribute(DATA_VE_MODE_ATTR);
    for (const target of registry.targets()) target.removeAttribute(DATA_VE_MARK_ATTR);
    targetsAtPoint.dispose();
    geometryOfTheFrame.dispose();
    stopTracking();
    stopWatchingDocuments?.();
    hover.dispose();
    frames?.dispose();
    registry.disposeAll();
    badge.dispose();
  };
}
