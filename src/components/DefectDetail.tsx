import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { usePhotosReady, useQuery } from '../api/context'
import { photoKindLabel, shortDate, unitName } from '../domain/format'
import type { DefectView } from '../domain/types'
import { FloorPlan } from './FloorPlan'
import { HouseholdCount, StatusLabel } from './labels'
import { Photo } from './Photo'

/** 입주민과 관리자가 함께 쓰는 하자 내용. 버튼은 각 화면이 붙인다. */
export function DefectDetail({ defect, showUnit }: { defect: DefectView; showUnit?: boolean }) {
  const isType = defect.scope === 'type'
  const planType = defect.unit?.planType ?? defect.planType
  const { data } = useQuery(`plan-${planType}-${isType}`, async (api) => {
    if (!planType) return null
    // 타입 글의 위치는 보는 사람 집의 방향에 맞춰 뒤집는다.
    const [plan, me] = await Promise.all([api.floorplan(planType), isType ? api.me() : null])
    return { plan, mirrored: me?.unit?.mirrored ?? false }
  })
  const plan = data?.plan
  const photosReady = usePhotosReady()

  return (
    <VStack gap={5}>
      {defect.review === 'pending' && (
        <Banner status="info" title="관리자 승인을 기다리는 글입니다" description="승인되기 전에는 다른 입주민에게 보이지 않습니다." />
      )}
      {defect.review === 'rejected' && <Banner status="warning" title="반려된 글입니다" description={defect.reviewReason} />}
      <Grid columns={{ minWidth: 300, max: 2 }} gap={6}>
        <VStack gap={4}>
          {defect.photos.length > 0 ? (
            <Grid columns={{ minWidth: 150, max: 2 }} gap={3}>
              {defect.photos.map((photo) => (
                <Photo key={photo.id} photo={photo} alt={`${photoKindLabel[photo.kind]} 찍은 사진`} caption={photoKindLabel[photo.kind]} />
              ))}
            </Grid>
          ) : (
            <Text color="secondary">{photosReady ? '사진이 없습니다.' : '사진 기능은 준비 중입니다.'}</Text>
          )}
        </VStack>
        <VStack gap={4}>
          <Text type="large">{defect.note || '설명이 없습니다.'}</Text>
          <MetadataList>
            {isType ? (
              <MetadataListItem label="같은 하자">
                <HouseholdCount count={defect.households} />
              </MetadataListItem>
            ) : (
              <MetadataListItem label="처리 상태">
                <StatusLabel status={defect.status} />
              </MetadataListItem>
            )}
            {isType && <MetadataListItem label="공개 범위">{defect.planType} 입주민</MetadataListItem>}
            {showUnit && defect.unit && <MetadataListItem label="동·호수">{unitName(defect.unit)}</MetadataListItem>}
            {defect.scope === 'common' && <MetadataListItem label="자세한 위치">{defect.placeDetail || '-'}</MetadataListItem>}
            {defect.scope !== 'unit' && <MetadataListItem label="작성자">{defect.isMine ? '나' : '입주민'}</MetadataListItem>}
            <MetadataListItem label="공종">{defect.trade || '잘 모름'}</MetadataListItem>
            <MetadataListItem label="발견일">{shortDate(defect.foundOn)}</MetadataListItem>
            <MetadataListItem label="등록일">{shortDate(defect.createdOn)}</MetadataListItem>
            <MetadataListItem label="수정일">{shortDate(defect.updatedOn)}</MetadataListItem>
            {!isType && <MetadataListItem label="완료일">{shortDate(defect.doneOn)}</MetadataListItem>}
          </MetadataList>
        </VStack>
      </Grid>
      {plan && defect.pin && (
        <VStack gap={2}>
          <Heading level={2}>도면 위치</Heading>
          <VStack maxWidth={560} width="100%">
            <Card padding={0}>
              <FloorPlan
                plan={plan}
                mirrored={defect.unit?.mirrored ?? data?.mirrored ?? false}
                label={`도면에 표시한 위치: ${defect.space}`}
                selectedRoom={defect.space}
                pins={[{ id: defect.id, no: defect.no, status: defect.status, at: defect.pin, label: defect.space }]}
              />
            </Card>
          </VStack>
        </VStack>
      )}
    </VStack>
  )
}
