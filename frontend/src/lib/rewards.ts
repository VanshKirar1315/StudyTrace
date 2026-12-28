import { useQuery } from '@tanstack/react-query'
import { api } from './api'

export interface Racer { name: string; joined: boolean; target?: number; minutes?: number; finished?: boolean }
export interface Owed { week: string; treat: string; i_won: boolean; received: boolean }
export interface Race {
  week: string; me: Racer; partner: Racer; winner: 'me' | 'partner' | null
  treat: { treat: string; agreed: boolean; mine: boolean } | null; owed: Owed[]
}
export interface Card { key: string; name: string; how: string; rarity: string; have: number; need: number; earned: boolean }
export interface Level { name: string; days: number; weeks: number; reached_on: string | null }
export interface Journey {
  names: [string, string]; since: string; days: number; sharing: boolean; weeks: number | null; minutes: number | null
  level: number; levels: Level[]; moments: { date: string; text: string }[]
}

const get = <T,>(url: string) => async () => (await api.get<T>(url)).data
// A missing partner is an answer, not a fault, so it is not retried.
const options = { retry: false, refetchInterval: 60_000 }

export const useRace = () => useQuery({ queryKey: ['rewards', 'race'], queryFn: get<Race>('/rewards/race'), ...options })
export const useCards = () => useQuery({ queryKey: ['rewards', 'cards'], queryFn: get<Card[]>('/rewards/cards'), ...options })
export const useJourney = () => useQuery({ queryKey: ['journey'], queryFn: get<Journey>('/rewards/journey'), ...options })

export const niceDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })