import { HStack } from '@astryxdesign/core/Stack'
import type { ReactNode } from 'react'

/** 관리자 목록 위의 거르는 칸 묶음. 휴대폰에서는 선택 칸 두 개가 한 줄을 나눠 쓰고 검색과 처리 상태는 한 줄씩 쓴다. */
export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <HStack className="filter-bar" gap={2} wrap="wrap" vAlign="center">
      {children}
    </HStack>
  )
}
