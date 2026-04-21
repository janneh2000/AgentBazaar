// Single in-process event bus that streams every nanopayment, settlement,
// task assignment, and agent completion to browser subscribers via SSE.

const subscribers = new Set();
const ringBuffer = [];
const RING_SIZE = 500;

/** Publish an event to every connected browser. */
export function emit(event) {
  const enriched = { ...event, t: event.t ?? Date.now() };
  ringBuffer.push(enriched);
  if (ringBuffer.length > RING_SIZE) ringBuffer.shift();
  const payload = `data: ${JSON.stringify(enriched)}\n\n`;
  for (const res of subscribers) {
    try { res.write(payload); } catch { /* drop */ }
  }
}

/** Attach an Express response as an SSE subscriber. */
export function subscribe(req, res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write(":\n\n");
  // Replay recent events so late joiners see history.
  for (const e of ringBuffer) res.write(`data: ${JSON.stringify(e)}\n\n`);
  subscribers.add(res);
  req.on("close", () => {
    subscribers.delete(res);
    try { res.end(); } catch { /* noop */ }
  });
}

export function history() {
  return ringBuffer.slice();
}
