export type NothingSelectedWords = {
  heading: string;
  wayTitle: string;
  countLabel: (count: number | undefined) => string;
  note: string;
  confirmLabel: (count: number) => string;
};
