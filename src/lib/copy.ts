import copy from '@/data/copy.json'
import type { Lang } from './types'
export type Copy = typeof copy.en
export const words = (l: Lang): Copy => copy[l]
export const message = (t: Copy, code: string) => t[code as keyof Copy] ?? t.offline
