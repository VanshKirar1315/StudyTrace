/** The browser's own speech recognition. Chrome and Edge have it; Firefox does not. */
interface Recognition {
  lang: string; interimResults: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void; abort(): void
}
type Maker = new () => Recognition
const found = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker }

export const SpeechMaker: Maker | undefined = found.SpeechRecognition ?? found.webkitSpeechRecognition
export type { Recognition }