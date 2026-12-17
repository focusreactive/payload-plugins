export const clearedByRestart = {
  settledAt: null,
  outcome: null,
  error: null,
};

export const clearedByRequeue = {
  ...clearedByRestart,
  startedAt: null,
  attempts: null,
};
