import type { Clock, Timers } from "../ports";

export const systemClock: Clock = { now: () => new Date() };

export const systemTimers: Timers = {
  now: () => performance.now(),
  after: (ms, run) => {
    const timer = setTimeout(run, ms);
    return () => {
      clearTimeout(timer);
    };
  },
};
