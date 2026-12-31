import { EmptyState } from '@astryxdesign/core/EmptyState'

export const NoPlan = () => (
  <EmptyState headingLevel={2} title="연결된 호수나 도면이 없습니다" description="관리자가 호수와 평면 타입을 확인하면 등록할 수 있습니다." />
)
