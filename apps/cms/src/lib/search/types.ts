export type SearchCollection = "page" | "post";

export interface SearchHit {
  collection: SearchCollection;
  documentId: string;
}

export interface SearchResultItem extends SearchHit {
  title: string;
  summary: string | null;
  url: string;
  imageUrl: string | null;
  imageAlt: string | null;
}
