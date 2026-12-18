export type UnlinkedListsAnswer = "skip" | "append" | "replace" | "rebuild";
type ListAnswer = "append" | "replace";
type ListAddress = string;

export type ListAnswers = Readonly<Record<ListAddress, ListAnswer>>;

export type ListPolicy = {
  readonly rebuild: boolean;
  readonly unlinkedLists: UnlinkedListsAnswer;
  readonly answers: ListAnswers;
};
