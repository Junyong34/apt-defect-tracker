import { Center } from '@astryxdesign/core/Center'
import { Spinner } from '@astryxdesign/core/Spinner'

export function PageLoading() {
  return (
    <Center minHeight="100dvh">
      <Spinner aria-label="불러오는 중" />
    </Center>
  )
}
