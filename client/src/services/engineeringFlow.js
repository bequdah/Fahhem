// UI simulation only. No network calls, no authority decisions.
export function pathFor(flow, hit) {
  if (flow.kind === 'direct') return ['browser','supabase','response'];
  if (flow.kind === 'health') return ['browser','api','response'];
  if (flow.kind === 'uncached') return ['browser','api','auth','gemini','response'];
  return ['browser','api','auth','cache',...(hit ? ['hit'] : ['gemini','save']),'response'];
}
