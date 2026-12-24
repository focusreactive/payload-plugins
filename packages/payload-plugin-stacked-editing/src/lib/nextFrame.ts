export const FRAME_WAIT_LIMIT_MS = 100;

export const onNextFrame = (run: () => void): (() => void) => {
  const waiting = { frame: 0, isSettled: false, timer: 0 as ReturnType<typeof setTimeout> | 0 };

  const settle = () => {
    waiting.isSettled = true;
    cancelAnimationFrame(waiting.frame);
    clearTimeout(waiting.timer);
  };

  const runOnce = () => {
    if (waiting.isSettled) {
      return;
    }
    settle();
    run();
  };

  waiting.frame = requestAnimationFrame(runOnce);
  waiting.timer = setTimeout(runOnce, FRAME_WAIT_LIMIT_MS);
  return settle;
};
