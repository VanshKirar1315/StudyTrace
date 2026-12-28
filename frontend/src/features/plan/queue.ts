/** Today's plan order, kept in this browser. The tasks and study time themselves live on the server. */
export interface Step { taskId: string; subjectId: string; title: string; minutes: number; done: boolean }
export interface Run { date: string; steps: Step[] }

const key = (userId: string) => `st:plan:${userId}`

export function loadRun(userId: string, today: string): Run | null {
  try {
    const run = JSON.parse(localStorage.getItem(key(userId)) ?? 'null') as Run | null
    return run && run.date === today && Array.isArray(run.steps) ? run : null
  } catch {
    return null
  }
}

export function storeRun(userId: string, run: Run | null) {
  try {
    if (run) localStorage.setItem(key(userId), JSON.stringify(run))
    else localStorage.removeItem(key(userId))
  } catch { /* storage blocked: the plan lasts until the page is closed */ }
}