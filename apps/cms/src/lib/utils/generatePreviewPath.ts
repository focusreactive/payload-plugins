export const generatePreviewPath = (path: string) =>
  `/next/preview?${new URLSearchParams({ path }).toString()}`;
