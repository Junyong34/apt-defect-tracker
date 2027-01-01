import { Icon } from '@astryxdesign/core/Icon'
import { ImageOff } from 'lucide-react'
import { Skeleton } from '@astryxdesign/core/Skeleton'
import { VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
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
  /** 목록 썸네일처럼 화면에 가까워졌을 때만 사진을 요청한다. */
  isLazy?: boolean
  compact?: boolean
}

/** 사진은 4:3 틀 안에 잘리지 않게 넣는다. 그래야 동그라미 위치가 어느 화면에서나 같다. */
export function Photo({ photo, alt, caption, onMark, compact, isLazy = false }: Props) {
  const [failedUrl, setFailedUrl] = useState<string>()
  const frameRef = useRef<HTMLElement>(null)
  const [isVisible, setIsVisible] = useState(false)
  const shouldLoad = !isLazy || isVisible || typeof IntersectionObserver === 'undefined'

  useEffect(() => {
    if (shouldLoad) return
    const target = frameRef.current
    if (!target) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '240px 0px' },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [shouldLoad])

  const { data: url, error } = useQuery(`photo-${photo.id}`, (api) => api.photoUrl(photo.id), { enabled: shouldLoad })

  const mark = (event: MouseEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    onMark?.({ x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height })
  }

  return (
    <VStack gap={1}>
      <VStack ref={frameRef} as="figure" onClick={onMark && mark} style={{ ...frameStyle, margin: 0, cursor: onMark && 'crosshair' }}>
        {url && failedUrl !== url ? (
          <img
            src={url}
            onError={() => setFailedUrl(url)}
            alt={alt}
            loading={isLazy ? 'lazy' : undefined}
            decoding="async"
            style={imageStyle}
          />
        ) : error || url ? (
          <VStack height="100%" gap={compact ? 0.5 : 1.5} padding={compact ? 1 : 3} hAlign="center" vAlign="center">
            <Icon icon={ImageOff} size={compact ? 'sm' : 'md'} color="secondary" />
            <Text type="supporting" size={compact ? 'xsm' : 'sm'} justify="center">
              {compact ? '불러오기 실패' : '사진을 불러오지 못했습니다'}
            </Text>
          </VStack>
        ) : (
          <Skeleton width="100%" height="100%" radius="none" />
        )}
        {photo.mark && url && failedUrl !== url && (
          <svg viewBox="0 0 400 300" aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <circle cx={photo.mark.x * 400} cy={photo.mark.y * 300} r={44} fill="none" stroke="var(--color-on-dark)" strokeWidth={11} />
            <circle cx={photo.mark.x * 400} cy={photo.mark.y * 300} r={44} fill="none" stroke="var(--color-error)" strokeWidth={6} />
          </svg>
        )}
      </VStack>
      {caption && <Text type="supporting">{caption}</Text>}
    </VStack>
  )
}
