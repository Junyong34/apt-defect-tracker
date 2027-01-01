import { VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import type { ReactNode } from 'react'
import { useApi, useQuery } from '../api/context'
import { PageHeading } from '../components/Page'
import { useAction } from '../components/useAction'
import { unitName } from '../domain/format'
import { useDirectionSkip } from '../pages/auth/directionSkip'
import { DirectionStep } from '../pages/auth/UnitFlow'

/**
 * 우리 집 도면의 방향이 추정뿐이면 입주민 화면보다 먼저 한 번 묻는다.
 * 방향이 틀린 도면에 하자를 찍으면 좌우가 반대인 곳에 남는다.
 */
export function DirectionGate({ children }: { children: ReactNode }) {
  const api = useApi()
  const act = useAction()
  const query = useQuery('direction-gate', async (a) => {
    const { uid, unit } = await a.me()
    const isAsking = Boolean(unit?.planType && !unit.isOrientationChecked && (await a.floorplan(unit.planType)))
    return { uid, unit: isAsking ? unit : null }
  })
  const { isSkipped, skip } = useDirectionSkip(query.data?.uid)
  const unit = query.data?.unit
  // 확인하는 동안이나 확인하지 못했을 때는 화면을 막지 않는다.
  if (!unit || isSkipped) return children

  return (
    <VStack width="100%" hAlign="center">
      <VStack gap={5} width="100%" maxWidth={720}>
        <VStack gap={1}>
          <PageHeading>도면 방향을 골라 주세요</PageHeading>
          <Text color="secondary">{`${unitName(unit)} 하자를 표시할 도면입니다. 한 번 고르면 같은 호수의 가족에게도 적용되고, 내 정보에서 바꿀 수 있습니다.`}</Text>
        </VStack>
        <DirectionStep
          planType={unit.planType}
          submitLabel="이 도면으로 정하기"
          unsureLabel="잘 모르겠어요. 나중에 고를게요"
          onSubmit={async (mirrored) => {
            if (mirrored === null) skip()
            else if (await act(() => api.setDirection(mirrored), '우리 집 도면을 정했습니다.')) query.reload()
          }}
        />
      </VStack>
    </VStack>
  )
}
