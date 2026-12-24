export type CollectionLabels = { singular: string | null; plural: string | null };

export type CollectionWords = {
  heading: string;
  countedHeading: (count: number) => string;
  counted: (count: number) => string;
  plural: string;
};
