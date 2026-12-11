import sharp from "sharp";

export type SeedImage = { key: string; alt: string; title: string; from: string; to: string };

/** Generated locally, so the seed needs no network and no binary files in the repository. */
export const IMAGES: SeedImage[] = [
  {
    key: "hero",
    alt: "Abstract waves in blue and violet",
    title: "Hero waves",
    from: "#4f46e5",
    to: "#06b6d4",
  },
  {
    key: "team",
    alt: "Warm gradient standing in for a team photo",
    title: "Team",
    from: "#f97316",
    to: "#db2777",
  },
  {
    key: "product",
    alt: "Green gradient standing in for a product shot",
    title: "Product",
    from: "#16a34a",
    to: "#0ea5e9",
  },
  {
    key: "office",
    alt: "Muted gradient standing in for the Lisbon office",
    title: "Lisbon office",
    from: "#64748b",
    to: "#0f172a",
  },
  {
    key: "workflow",
    alt: "Diagram-like gradient for the translation workflow",
    title: "Workflow",
    from: "#a855f7",
    to: "#22d3ee",
  },
  {
    key: "blog",
    alt: "Soft gradient used as a blog cover",
    title: "Blog cover",
    from: "#facc15",
    to: "#f97316",
  },
];

export const LOGO: SeedImage = {
  key: "logo",
  alt: "Northwind logo",
  title: "Northwind",
  from: "#0f172a",
  to: "#4f46e5",
};

export const renderImage = async ({ title, from, to }: SeedImage): Promise<Buffer> => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>
    </linearGradient></defs>
    <rect width="1600" height="900" fill="url(#g)"/>
    <circle cx="1250" cy="220" r="260" fill="#ffffff" fill-opacity="0.08"/>
    <circle cx="300" cy="760" r="340" fill="#000000" fill-opacity="0.08"/>
    <text x="96" y="820" font-family="Helvetica, Arial, sans-serif" font-size="88" font-weight="700"
      fill="#ffffff" fill-opacity="0.92">${title}</text>
  </svg>`;
  return await sharp(Buffer.from(svg)).png().toBuffer();
};
