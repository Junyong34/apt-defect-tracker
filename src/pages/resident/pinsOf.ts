import type { Pin } from '../../components/plan'
import { defectTitle, statusLabel } from '../../domain/format'
import type { DefectView } from '../../domain/types'

export const pinsOf = (defects: DefectView[]): Pin[] =>
  defects.flatMap(({ id, no, status, pin, ...rest }) =>
    pin ? [{ id, no, status, at: pin, label: `${no}번 ${defectTitle(rest)}, ${statusLabel[status]}` }] : [],
  )
