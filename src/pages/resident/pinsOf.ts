import type { Pin } from '../../components/plan'
import { defectTitle, statusLabel } from '../../domain/format'
import type { DefectView } from '../../domain/types'

export const pinsOf = (defects: DefectView[]): Pin[] =>
  defects.flatMap<Pin>(({ id, no, scope, status, pin, ...rest }) => {
    if (!pin) return []
    const title = `${no}번 ${defectTitle(rest)}`
    // 우리 타입 글에는 처리 상태가 없다.
    return scope === 'type' ? [{ id, no, status: null, at: pin, label: title }] : [{ id, no, status, at: pin, label: `${title}, ${statusLabel[status]}` }]
  })
