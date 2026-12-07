type Task = () => Promise<unknown> | unknown;

const pending: Task[] = [];

export const after = (task: Task) => {
  pending.push(task);
};

export const pendingAfterTasks = () => pending.length;

export const runAfterTasks = async () => {
  await Promise.all(pending.splice(0).map((task) => task()));
};
