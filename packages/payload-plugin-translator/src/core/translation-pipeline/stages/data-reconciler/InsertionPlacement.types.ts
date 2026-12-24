export type SourceIndex = number;

export type TargetIndex = number;

export type Placement = {
  after: Map<TargetIndex, SourceIndex[]>;
  before: Map<TargetIndex, SourceIndex[]>;
  atEnd: SourceIndex[];
};
