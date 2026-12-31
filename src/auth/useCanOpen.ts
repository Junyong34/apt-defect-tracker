import { resolveAccess, type Area } from './access'
import { useSession } from './SessionContext'

/** 열 수 없는 화면으로 가는 메뉴와 버튼을 숨길 때 쓴다. */
export const useCanOpen = (area: Area) => resolveAccess(useSession(), area).kind === 'allow'
