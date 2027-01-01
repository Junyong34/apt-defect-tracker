import { Grid } from '@astryxdesign/core/Grid'
import { useLightbox } from '@astryxdesign/core/Lightbox'
import { VStack } from '@astryxdesign/core/Stack'
import { useEffect, useRef, useState } from 'react'
import { useQuery } from '../api/context'
import { photoKindLabel } from '../domain/format'
import type { PhotoRef } from '../domain/types'
import { viewerPhoto } from '../lib/viewerPhoto'
import { Photo } from './Photo'

/** 사진을 누르면 크게 열린다. 핀치와 두 번 누르기로 확대하고, 밀거나 좌우 버튼으로 넘긴다. */
export function PhotoGallery({ photos }: { photos: PhotoRef[] }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const key = JSON.stringify(photos)
  const { data: urls } = useQuery(`gallery-${key}`, (api) =>
    Promise.all(photos.map(async (photo) => ({ photo, url: await api.photoUrl(photo.id).catch(() => null) }))),
  )
  /** 크게 볼 때 쓰는 주소. 읽지 못한 사진은 null */
  const [drawn, setDrawn] = useState<Record<string, string | null>>({})

  useEffect(() => {
    const root = rootRef.current
    if (!urls || !root) return
    let isCurrent = true
    const made: string[] = []
    const run = async () => {
      for (const { photo, url } of urls) {
        if (!url || !isCurrent) continue
        const src = await viewerPhoto(url, photo.mark, root).catch(() => null)
        if (src && src !== url) made.push(src)
        if (isCurrent) setDrawn((before) => ({ ...before, [photo.id]: src }))
      }
      if (!isCurrent) made.forEach((src) => URL.revokeObjectURL(src))
    }
    void run()
    return () => {
      isCurrent = false
      made.forEach((src) => URL.revokeObjectURL(src))
      setDrawn({})
    }
  }, [urls])

  const shown = (urls ?? []).flatMap(({ photo, url }) => {
    const src = drawn[photo.id] === undefined ? url : drawn[photo.id]
    return src ? [{ id: photo.id, src, alt: `${photoKindLabel[photo.kind]} 찍은 사진`, caption: photoKindLabel[photo.kind] }] : []
  })
  const lightbox = useLightbox({ media: shown.map(({ src, alt, caption }) => ({ src, alt, caption })), hasZoom: true })

  return (
    <>
      <Grid ref={rootRef} columns={{ minWidth: 112, max: 2 }} gap={3}>
        {photos.map((photo) => {
          const index = shown.findIndex(({ id }) => id === photo.id)
          const label = photoKindLabel[photo.kind]
          const view = <Photo photo={photo} alt={`${label} 찍은 사진`} caption={label} />
          return index < 0 ? (
            <VStack key={photo.id}>{view}</VStack>
          ) : (
            <VStack key={photo.id} className="photo-trigger" {...lightbox.getTriggerProps(index)} aria-label={`${label} 찍은 사진 크게 보기`}>
              {view}
            </VStack>
          )
        })}
      </Grid>
      {lightbox.element}
    </>
  )
}
