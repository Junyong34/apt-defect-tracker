import type { Pin } from '../../components/plan'
import { defectTitle, statusLabel } from '../../domain/format'
import type { DefectView } from '../../domain/types'

export const pinsOf = (defects: DefectView[]): Pin[] =>
  defects.flatMap<Pin>(({ id, no, scope, status, pin, placeDetail, note, photos, ...rest }) => {
    if (!pin) return []
    const title = `${no}번 ${defectTitle(rest)}`
    const description = (placeDetail ? `${placeDetail} · ${note}` : note).trim() || undefined
    const photo = photos.find((p) => p.kind === 'near') ?? photos[0]
    // 우리 타입 글에는 처리 상태가 없다.
    return scope === 'type'
      ? [{ id, no, status: null, at: pin, label: title, description, photo }]
      : [{ id, no, status, at: pin, label: `${title}, ${statusLabel[status]}`, description, photo }]
  })
