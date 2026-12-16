import { WorkflowIndicator } from "./WorkflowIndicator";

interface HeaderActionProps {
  collectionSlug?: string;
  docID?: number | string;
}

export const WorkflowHeaderAction = ({ collectionSlug, docID }: HeaderActionProps) =>
  collectionSlug && docID !== undefined && docID !== "" ? (
    <WorkflowIndicator
      collection={collectionSlug}
      id={String(docID)}
      key={`${collectionSlug}/${docID}`}
    />
  ) : null;
