import { EmptyState } from '@astryxdesign/core/EmptyState'
import { List, ListItem } from '@astryxdesign/core/List'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import type { ReactNode } from 'react'
import { defectTitle, shortDate } from '../domain/format'
import type { DefectView } from '../domain/types'
import { ReviewBadge, StatusLabel } from './labels'
import { Photo } from './Photo'

type Props = {
  defects: DefectView[]
  hrefOf: (defect: DefectView) => string
  emptyTitle: string
  emptyDescription?: string
  emptyAction?: ReactNode
  showReview?: boolean
}

export function DefectList({ defects, hrefOf, emptyTitle, emptyDescription, emptyAction, showReview }: Props) {
  if (defects.length === 0) {
    return <EmptyState headingLevel={2} title={emptyTitle} description={emptyDescription} actions={emptyAction} />
  }
  return (
    <List hasDividers edge="flush">
      {defects.map((defect) => {
        const photo = defect.photos.find((p) => p.kind === 'near') ?? defect.photos[0]
        return (
          <ListItem
            key={defect.id}
            href={hrefOf(defect)}
            align="start"
            startContent={
              photo && (
                <VStack width={92}>
                  <Photo photo={photo} alt="" />
                </VStack>
              )
            }
            label={
              <Text weight="semibold">
                {defect.no}. {defectTitle(defect)}
              </Text>
            }
            description={
              <VStack gap={1}>
                <Text color="secondary" maxLines={2} hasTruncateTooltip={false}>
                  {defect.placeDetail ? `${defect.placeDetail} · ${defect.note}` : defect.note}
                </Text>
                <HStack gap={3} vAlign="center" wrap="wrap">
                  {showReview && defect.review !== 'approved' && defect.review ? (
                    <ReviewBadge review={defect.review} />
                  ) : (
                    <StatusLabel status={defect.status} />
                  )}
                  <Text type="supporting">
                    {defect.doneOn ? `완료 ${shortDate(defect.doneOn)}` : `등록 ${shortDate(defect.createdOn)}`}
                  </Text>
                </HStack>
              </VStack>
            }
          />
        )
      })}
    </List>
  )
}
