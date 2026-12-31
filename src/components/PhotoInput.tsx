import { Button } from '@astryxdesign/core/Button'
import { FileInput } from '@astryxdesign/core/FileInput'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { ApiError } from '../api/ApiError'
import { useApi } from '../api/context'
import type { PhotoKind, PhotoRef } from '../domain/types'
import { shrinkPhoto } from '../lib/shrinkPhoto'
import { Photo } from './Photo'

type Props = {
  kind: PhotoKind
  label: string
  description?: string
  value: PhotoRef | undefined
  onChange: (photo: PhotoRef | undefined) => void
}

export function PhotoInput({ kind, label, description, value, onChange }: Props) {
  const api = useApi()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const upload = async (file: File | File[] | null) => {
    if (!(file instanceof File)) return
    setIsLoading(true)
    setError('')
    try {
      const id = await api.uploadPhoto(await shrinkPhoto(file))
      onChange({ id, kind, mark: null })
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '이 사진은 열 수 없습니다. 다른 사진을 골라 주세요.')
    } finally {
      setIsLoading(false)
    }
  }

  if (value) {
    const canMark = kind !== 'done'
    return (
      <VStack gap={2}>
        <Text type="label">{label}</Text>
        <Photo photo={value} alt={label} onMark={canMark ? (mark) => onChange({ ...value, mark }) : undefined} />
        {canMark && <Text type="supporting">하자가 있는 곳을 누르면 빨간 동그라미가 생깁니다.</Text>}
        <HStack gap={2}>
          <Button label="다른 사진으로" size="sm" onClick={() => onChange(undefined)} />
          {value.mark && <Button label="동그라미 지우기" size="sm" variant="ghost" onClick={() => onChange({ ...value, mark: null })} />}
        </HStack>
      </VStack>
    )
  }
  return (
    <FileInput
      label={label}
      description={description}
      accept="image/*"
      value={null}
      onChange={upload}
      isLoading={isLoading}
      status={error ? { type: 'error', message: error } : undefined}
    />
  )
}
