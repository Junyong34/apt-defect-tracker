import { Button } from '@astryxdesign/core/Button'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { ToggleButton, ToggleButtonGroup } from '@astryxdesign/core/ToggleButton'
import { photoKindLabel } from '../domain/format'
import type { PhotoRef } from '../domain/types'
import { Photo } from './Photo'

/** 이미 올린 사진의 종류와 하자 위치를 정한다. 빼면 undefined를 준다. */
export function PickedPhoto({ label, photo, onChange }: { label: string; photo: PhotoRef; onChange: (photo: PhotoRef | undefined) => void }) {
  return (
    <VStack gap={2}>
      <Text type="label">{label}</Text>
      <Photo photo={photo} alt={label} onMark={(mark) => onChange({ ...photo, mark })} />
      <HStack gap={2} wrap="wrap" vAlign="center">
        <ToggleButtonGroup
          label={`${label} 종류`}
          size="sm"
          value={photo.kind}
          onChange={(kind) => (kind === 'far' || kind === 'near') && onChange({ ...photo, kind })}
        >
          <ToggleButton label={photoKindLabel.far} value="far" />
          <ToggleButton label={photoKindLabel.near} value="near" />
        </ToggleButtonGroup>
        {photo.mark && <Button label="동그라미 지우기" size="sm" variant="ghost" onClick={() => onChange({ ...photo, mark: null })} />}
        <Button label="빼기" size="sm" variant="ghost" onClick={() => onChange(undefined)} />
      </HStack>
    </VStack>
  )
}
