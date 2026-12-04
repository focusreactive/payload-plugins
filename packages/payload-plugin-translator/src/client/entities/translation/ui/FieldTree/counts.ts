export const blocks = (count: number): string => {
  return `${count} ${count === 1 ? "block" : "blocks"}`;
};

export const fieldCount = (count: number): string => {
  return `${count} ${count === 1 ? "field" : "fields"}`;
};
