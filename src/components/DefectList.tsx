import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { List, ListItem } from '@astryxdesign/core/List'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useRef, type ReactNode } from 'react'
import { defectTitle, shortDate } from '../domain/format'
import type { DefectView } from '../domain/types'
import { HouseholdCount, ReviewBadge, StatusLabel } from './labels'
import { Photo } from './Photo'

export type DefectSelection = {
  ids: readonly string[]
  onToggle: (id: string) => void
  canSelect?: (defect: DefectView) => boolean
}

type Props = {
  defects: DefectView[]
  hrefOf: (defect: DefectView) => string
  emptyTitle: string
  emptyDescription?: string
  emptyAction?: ReactNode
  showReview?: boolean
  /** 우리 집 목록에서 사진 장수와 도면 미표시 여부를 함께 보여준다. */
  showUnitMeta?: boolean
  /** 목록 썸네일은 화면에 가까워졌을 때만 요청한다. */
  isLazyPhotos?: boolean
  /** 일괄 상태 변경을 위한 선택 모드 */
  selection?: DefectSelection
}

function DefectRow({
  defect,
  href,
  showReview,
  showUnitMeta,
  isLazyPhotos,
  selection,
}: {
  defect: DefectView
  href: string
  showReview?: boolean
  showUnitMeta?: boolean
  isLazyPhotos?: boolean
  selection?: DefectSelection
}) {
  const checkboxRef = useRef<HTMLInputElement>(null)
  const photo = defect.photos.find((p) => p.kind === 'near') ?? defect.photos[0]
  const canSelect = selection ? (selection.canSelect?.(defect) ?? true) : false
  const isSelected = selection ? selection.ids.includes(defect.id) : false

  const startContent =
    selection || photo ? (
      <HStack gap={2} vAlign="center">
        {selection && (
          <CheckboxInput
            ref={checkboxRef}
            label={`${defect.no}번 ${defectTitle(defect)} 선택`}
            isLabelHidden
            value={isSelected}
            isDisabled={!canSelect}
            onChange={() => selection.onToggle(defect.id)}
          />
        )}
        {photo && (
          <VStack width={92}>
            <Photo photo={photo} alt="" isLazy={isLazyPhotos} />
          </VStack>
        )}
      </HStack>
    ) : undefined

  return (
    <ListItem
      href={selection ? undefined : href}
      interactiveRef={selection ? checkboxRef : undefined}
      isSelected={isSelected}
      align="start"
      startContent={startContent}
      label={
        <Text weight="semibold">
          {defect.no}. {defectTitle(defect)}
        </Text>
      }
      description={
        <VStack gap={1}>
          {showReview && <Text type="supporting">{defect.planType ? `${defect.planType} 타입` : '아파트 시설'}</Text>}
          <Text color="secondary" maxLines={2} hasTruncateTooltip={false}>
            {defect.placeDetail ? `${defect.placeDetail} · ${defect.note}` : defect.note}
          </Text>
          <HStack gap={3} vAlign="center" wrap="wrap">
            {showReview && defect.review !== 'approved' && defect.review ? (
              <ReviewBadge review={defect.review} />
            ) : defect.scope === 'type' ? (
              <HouseholdCount count={defect.households} />
            ) : (
              <StatusLabel status={defect.status} isDecorative />
            )}
            <Text type="supporting">{defect.doneOn ? `완료일 ${shortDate(defect.doneOn)}` : `등록일 ${shortDate(defect.createdOn)}`}</Text>
            {showUnitMeta && (
              <Text type="supporting">{defect.photos.length > 0 ? `사진 ${defect.photos.length}장` : '사진 없음'}</Text>
            )}
            {showUnitMeta && defect.scope === 'unit' && !defect.pin && (
              <Text type="supporting" color="accent" weight="medium">
                도면 미표시
              </Text>
            )}
          </HStack>
        </VStack>
      }
    />
  )
}

export function DefectList({
  defects,
  hrefOf,
  emptyTitle,
  emptyDescription,
  emptyAction,
  showReview,
  showUnitMeta,
  isLazyPhotos = true,
  selection,
}: Props) {
  if (defects.length === 0) {
    return <EmptyState headingLevel={2} title={emptyTitle} description={emptyDescription} actions={emptyAction} />
  }
  return (
    <List hasDividers edge="flush">
      {defects.map((defect) => (
        <DefectRow
          key={defect.id}
          defect={defect}
          href={hrefOf(defect)}
          showReview={showReview}
          showUnitMeta={showUnitMeta}
          isLazyPhotos={isLazyPhotos}
          selection={selection}
        />
      ))}
    </List>
  )
}
