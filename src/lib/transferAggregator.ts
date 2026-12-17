import type { TransferEvent } from './tauri';

const PROGRESS_FLUSH_MS = 100;

export function createTransferAggregator(
  dispatch: (ev: TransferEvent) => void,
  intervalMs = PROGRESS_FLUSH_MS,
): (ev: TransferEvent) => void {
  let queue: TransferEvent[] = [];
  let progressIndex = new Map<string, number>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    if (timer != null) {
      clearTimeout(timer);
      timer = null;
    }
    if (queue.length === 0) return;
    const events = queue;
    queue = [];
    progressIndex = new Map();
    for (const ev of events) dispatch(ev);
  };

  const schedule = () => {
    if (timer != null) return;
    timer = setTimeout(flush, intervalMs);
  };

  return (ev: TransferEvent) => {
    if (ev.event !== 'Progress') {
      flush();
      dispatch(ev);
      return;
    }
    const index = progressIndex.get(ev.data.id);
    if (index === undefined) {
      progressIndex.set(ev.data.id, queue.length);
      queue.push(ev);
    } else {
      queue[index] = ev;
    }
    schedule();
  };
}
