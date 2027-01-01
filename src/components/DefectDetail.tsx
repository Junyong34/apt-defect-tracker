import { Banner } from '@astryxdesign/core/Banner'
import { Divider } from '@astryxdesign/core/Divider'
import { Grid } from '@astryxdesign/core/Grid'
import { StackItem, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import type { ReactNode } from 'react'
import { useQuery } from '../api/context'
import { photoKindLabel, shortDate, unitName } from '../domain/format'
import type { DefectView } from '../domain/types'
import { DetailCard, DetailRow } from './DetailCard'
import { FloorPlan } from './FloorPlan'
import { HouseholdCount, StatusLabel } from './labels'
import { Photo } from './Photo'

type Props = {
  defect: DefectView
  showUnit?: boolean
  /** 첫 카드 맨 위의 번호·상태·제목. 없으면 상태를 상세 정보에 적는다. */
  header?: ReactNode
  /** 상세 정보 아래에 두는 처리 카드 */
  actions?: ReactNode
}

/** 입주민과 관리자가 함께 쓰는 하자 내용. 제목과 버튼은 각 화면이 붙인다. */
export function DefectDetail({ defect, showUnit, header, actions }: Props) {
  const isType = defect.scope === 'type'
  const planType = defect.unit?.planType ?? defect.planType
  const { data } = useQuery(`plan-${planType}-${isType}`, async (api) => {
    if (!planType) return null
    // 타입 글의 위치는 보는 사람 집의 방향에 맞춰 뒤집는다.
    const [plan, me] = await Promise.all([api.floorplan(planType), isType ? api.me() : null])
    return { plan, mirrored: me?.unit?.mirrored ?? false }
  })
  const plan = data?.plan

  return (
    <VStack gap={4}>
      {defect.review === 'pending' && (
        <Banner status="info" title="관리자 승인을 기다리는 글입니다" description="승인되기 전에는 다른 입주민에게 보이지 않습니다." />
      )}
      {defect.review === 'rejected' && <Banner status="warning" title="반려된 글입니다" description={defect.reviewReason} />}
      <Grid gap={4} className="detail-layout">
        <StackItem className="detail-summary">
          <DetailCard>
            {header}
            {header && <Divider />}
            <VStack gap={2}>
              <Text color="secondary">하자 사진</Text>
              {defect.photos.length > 0 ? (
                <Grid columns={{ minWidth: 112, max: 2 }} gap={3}>
                  {defect.photos.map((photo) => (
                    <Photo key={photo.id} photo={photo} alt={`${photoKindLabel[photo.kind]} 찍은 사진`} caption={photoKindLabel[photo.kind]} />
                  ))}
                </Grid>
              ) : (
                <Text>사진이 없습니다.</Text>
              )}
            </VStack>
            <VStack gap={2}>
              <Text color="secondary">하자 내용</Text>
              <VStack className="detail-note" padding={3}>
                <Text>{defect.note || '설명이 없습니다.'}</Text>
              </VStack>
            </VStack>
          </DetailCard>
        </StackItem>
        <VStack gap={4} className="detail-side">
          <DetailCard title="상세 정보">
            <VStack as="dl" style={{ margin: 0 }}>
              {!header && isType && (
                <DetailRow label="같은 하자">
                  <HouseholdCount count={defect.households} />
                </DetailRow>
              )}
              {!header && !isType && (
                <DetailRow label="처리 상태">
                  <StatusLabel status={defect.status} />
                </DetailRow>
              )}
              {isType && <DetailRow label="공개 범위">{defect.planType} 입주민</DetailRow>}
              {showUnit && defect.unit && <DetailRow label="동·호수">{unitName(defect.unit)}</DetailRow>}
              {defect.scope === 'common' && <DetailRow label="자세한 위치">{defect.placeDetail || '-'}</DetailRow>}
              {defect.scope !== 'unit' && <DetailRow label="작성자">{defect.isMine ? '나' : '입주민'}</DetailRow>}
              <DetailRow label="공종">{defect.trade || '잘 모름'}</DetailRow>
              <DetailRow label="발견일">{shortDate(defect.foundOn)}</DetailRow>
              <DetailRow label="등록일">{shortDate(defect.createdOn)}</DetailRow>
              <DetailRow label="수정일">{shortDate(defect.updatedOn)}</DetailRow>
              {!isType && <DetailRow label="완료일">{shortDate(defect.doneOn)}</DetailRow>}
            </VStack>
          </DetailCard>
          {actions}
        </VStack>
        {plan && defect.pin && (
          <StackItem className="detail-plan">
            <DetailCard title="도면 위치">
              <VStack className="detail-plan-frame">
                <FloorPlan
                  plan={plan}
                  mirrored={defect.unit?.mirrored ?? data?.mirrored ?? false}
                  label={`도면에 표시한 위치: ${defect.space}`}
                  selectedRoom={defect.space}
                  pins={[{ id: defect.id, no: defect.no, status: isType ? null : defect.status, at: defect.pin, label: defect.space }]}
                />
              </VStack>
            </DetailCard>
          </StackItem>
        )}
      </Grid>
    </VStack>
  )
}
