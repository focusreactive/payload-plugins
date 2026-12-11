export type SegmentPosition = number;

/**
 * An index into a list whose rows are the locale's own — `localized`, or under a localized ancestor —
 * so the same index names a different row in each locale.
 */
export type OwnRowStep = { at: SegmentPosition; isBlocks: boolean };

export type Walk = { next: SegmentPosition; perLocale: boolean; ownRows: readonly OwnRowStep[] };
