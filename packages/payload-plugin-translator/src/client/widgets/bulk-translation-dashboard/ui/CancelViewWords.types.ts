export type CancelViewWords = {
  heading: string;
  wayTitle: string;
  countLabel: (count: number | undefined) => string;
  note: string;
  confirmLabel: (count: number) => string;
};
