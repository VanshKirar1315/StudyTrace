/** The chat header asks for a call; the call screen lives above all pages. */
export const startCall = (video: boolean) => window.dispatchEvent(new CustomEvent('st:call', { detail: { video } }))