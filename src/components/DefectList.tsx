import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Icon } from '@astryxdesign/core/Icon'
import { List, ListItem } from '@astryxdesign/core/List'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useRef, type ReactNode } from 'react'
import { defectTitle, shortDate } from '../domain/format'
import type { DefectView } from '../domain/types'
import { HouseholdCount, ReviewBadge, StatusLabel, UnplacedLabel } from './labels'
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
  compactEmpty?: boolean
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
  isNarrow,
  selection,
}: {
  defect: DefectView
  href: string
  showReview?: boolean
  showUnitMeta?: boolean
  isLazyPhotos?: boolean
  isNarrow: boolean
  selection?: DefectSelection
}) {
  const checkboxRef = useRef<HTMLInputElement>(null)
  const photo = defect.photos.find((p) => p.kind === 'near') ?? defect.photos[0]
  const canSelect = selection ? (selection.canSelect?.(defect) ?? true) : false
  const isSelected = selection ? selection.ids.includes(defect.id) : false
  const rightAlignStatus = Boolean(showUnitMeta && !isNarrow)

  const statusNode =
    showReview && defect.review !== 'approved' && defect.review ? (
      <ReviewBadge review={defect.review} />
    ) : defect.scope === 'type' ? (
      <HouseholdCount count={defect.households} />
    ) : (
      <StatusLabel status={defect.status} isDecorative />
    )

  const unplacedNode = showUnitMeta && defect.scope === 'unit' && !defect.pin ? <UnplacedLabel /> : null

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
          <VStack width={showUnitMeta ? '5rem' : 92}>
            <Photo photo={photo} alt="" compact={showUnitMeta} isLazy={isLazyPhotos} />
          </VStack>
        )}
      </HStack>
    ) : undefined

  const endContent = rightAlignStatus ? (
    <HStack gap={3} vAlign="center">
      {unplacedNode}
      {statusNode}
      {!selection && <Icon icon="chevronRight" size="sm" color="secondary" />}
    </HStack>
  ) : !selection ? (
    <Icon icon="chevronRight" size="sm" color="secondary" />
  ) : undefined

  return (
    <ListItem
      href={selection ? undefined : href}
      interactiveRef={selection ? checkboxRef : undefined}
      isSelected={isSelected}
      align={rightAlignStatus ? 'center' : 'start'}
      startContent={startContent}
      endContent={endContent}
      label={
        <Text weight="semibold">
          <Text as="span" color="secondary" hasTabularNumbers>
            {defect.no}.
          </Text>{' '}
          {defectTitle(defect)}
        </Text>
      }
      description={
        <VStack gap={1}>
          {showReview && <Text type="supporting">{defect.planType ? `${defect.planType} 타입` : '아파트 시설'}</Text>}
          <Text color="secondary" maxLines={2} hasTruncateTooltip={false}>
            {defect.placeDetail ? `${defect.placeDetail} · ${defect.note}` : defect.note}
          </Text>
          <HStack gap={2} vAlign="center" wrap="wrap">
            {!rightAlignStatus && statusNode}
            {!rightAlignStatus && unplacedNode}
            <HStack gap={2} wrap="wrap">
              <Text type="supporting" hasTabularNumbers>
                {defect.doneOn ? `완료일 ${shortDate(defect.doneOn)}` : `등록일 ${shortDate(defect.createdOn)}`}
              </Text>
              {showUnitMeta && (
                <Text type="supporting" hasTabularNumbers>
                  {defect.photos.length > 0 ? `사진 ${defect.photos.length}장` : '사진 없음'}
                </Text>
              )}
            </HStack>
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
  compactEmpty,
  showReview,
  showUnitMeta,
  isLazyPhotos = true,
  selection,
}: Props) {
  const isNarrow = useMediaQuery('(max-width: 48em)')
  if (defects.length === 0) {
    return (
      <EmptyState
        isCompact={compactEmpty}
        headingLevel={compactEmpty ? 3 : 2}
        title={emptyTitle}
        description={emptyDescription}
        actions={emptyAction}
      />
    )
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
          isNarrow={isNarrow}
          selection={selection}
        />
      ))}
    </List>
  )
}
