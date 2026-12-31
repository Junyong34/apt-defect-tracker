import { VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import type { CSSProperties, MouseEvent, ReactNode } from 'react'
import { useQuery } from '../api/context'
import type { PhotoRef, Point } from '../domain/types'

const frameStyle: CSSProperties = {
  position: 'relative',
  aspectRatio: '4 / 3',
  overflow: 'hidden',
  background: 'var(--color-background-muted)',
  borderRadius: 'var(--radius-element)',
}

/** 밝은 사진이 배경에 묻히지 않게 틀 안쪽에 선을 긋는다. 바깥 크기는 바뀌지 않아 동그라미 위치도 그대로다. */
const imageStyle: CSSProperties = {
  width: '100%',
  height: '100%',
  objectFit: 'contain',
  borderRadius: 'inherit',
  outline: 'var(--border-width) solid var(--color-border)',
  outlineOffset: 'calc(-1 * var(--border-width))',
}

type Props = {
  photo: PhotoRef
  alt: string
  caption?: ReactNode
  /** 사진을 누른 위치. 4:3 틀 안의 비율 */
  onMark?: (point: Point) => void
}

/** 사진은 4:3 틀 안에 잘리지 않게 넣는다. 그래야 동그라미 위치가 어느 화면에서나 같다. */
export function Photo({ photo, alt, caption, onMark }: Props) {
  const { data: url, error } = useQuery(`photo-${photo.id}`, (api) => api.photoUrl(photo.id))

  const mark = (event: MouseEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    onMark?.({ x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height })
  }

  return (
    <VStack gap={1}>
      <VStack as="figure" onClick={onMark && mark} style={{ ...frameStyle, margin: 0, cursor: onMark && 'crosshair' }}>
        {url && <img src={url} alt={alt} style={imageStyle} />}
        {error && (
          <VStack height="100%" hAlign="center" vAlign="center">
            <Text type="supporting">사진을 불러오지 못했습니다</Text>
          </VStack>
        )}
        {photo.mark && (
          <svg viewBox="0 0 400 300" aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <circle cx={photo.mark.x * 400} cy={photo.mark.y * 300} r={44} fill="none" stroke="#fff" strokeWidth={11} />
            <circle cx={photo.mark.x * 400} cy={photo.mark.y * 300} r={44} fill="none" stroke="#e0261b" strokeWidth={6} />
          </svg>
        )}
      </VStack>
      {caption && <Text type="supporting">{caption}</Text>}
    </VStack>
  )
}
