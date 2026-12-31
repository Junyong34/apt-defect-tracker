import { createContext } from 'react'
import { guides, type GuideEntry } from './guides'

/** 관리자 설명은 관리자 화면을 열 때만 내려받게 AdminApp이 따로 넣는다. */
export const GuideContext = createContext<GuideEntry[]>(guides)
