import { useEffect, useRef, useState } from 'react';
import { recordAttempts } from './mistakes';

// Serial batches preserve answer order; retry the same event IDs after an ambiguous failure.
export default function useMistakeQueue(userId) {
  const tasks = useRef([]);
  const running = useRef(false);
  const mounted = useRef(true);
  const [state, setState] = useState({ pending: 0, error: '', revision: 0 });
  useEffect(() => {
    mounted.current = true;
    function beforeUnload(event) {
      if (tasks.current.length) { event.preventDefault(); event.returnValue = ''; }
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => { mounted.current = false; window.removeEventListener('beforeunload', beforeUnload); };
  }, []);
  async function flush() {
    if (running.current || !userId) return;
    running.current = true;
    setState(s => ({ ...s, error: '', pending: tasks.current.length }));
    try {
      while (tasks.current.length && mounted.current) {
        const task = tasks.current[0];
        // Retain resolved events if the network request fails.
        task.events ??= await task.build();
        if (!mounted.current) break;
        await recordAttempts(userId, task.events);
        tasks.current.shift();
        if (mounted.current) setState(s => ({ pending: tasks.current.length, error: '', revision: s.revision + 1 }));
      }
    } catch (error) {
      if (mounted.current) setState(s => ({ ...s, error: error.message || 'Could not sync attempts.' }));
    } finally { running.current = false; }
  }
  function enqueue(build) {
    if (!userId) return;
    tasks.current.push({ build });
    setState(s => ({ ...s, pending: tasks.current.length }));
    if (!running.current && !state.error) void flush();
  }
  return { ...state, enqueue, retry: flush };
}
