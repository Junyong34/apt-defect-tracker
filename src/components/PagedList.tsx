import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Pagination } from '@astryxdesign/core/Pagination'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useRef, type ReactNode } from 'react'
import type { QueryState } from '../api/context'
import type { Paged } from '../api/types'
import { PAGE_SIZE } from '../domain/page'
import { QueryView } from './Page'

type Props<T> = { query: QueryState<Paged<T>>; /** 세는 말 */ unit?: string; onPage: (page: number) => void; children: (rows: T[]) => ReactNode }

/** 목록 한 쪽과 건수, 쪽 번호. 거르는 칸은 이 밖에 두어야 새로 불러오는 동안 입력이 끊기지 않는다. */
export function PagedList<T>({ query, unit = '건', onPage, children }: Props<T>) {
  const top = useRef<HTMLElement>(null)
  const isNarrow = useMediaQuery('(max-width: 640px)')
  return (
    <QueryView query={query}>
      {({ rows, total, page }) => {
        const first = (page - 1) * PAGE_SIZE + 1
        const range = total > PAGE_SIZE ? ` 중 ${first.toLocaleString()}~${(first + rows.length - 1).toLocaleString()}` : ''
        return (
          <VStack ref={top} gap={3} aria-busy={query.isStale} style={{ scrollMarginBlockStart: 'var(--spacing-4)' }}>
            <Text color="secondary" hasTabularNumbers>
              {query.isStale ? '불러오는 중' : `${total.toLocaleString()}${unit}${range}`}
            </Text>
            {children(rows)}
            {total > PAGE_SIZE && (
              <HStack hAlign="center">
                <Pagination
                  label="쪽 이동"
                  variant={isNarrow ? 'compact' : 'pages'}
                  page={page}
                  totalItems={total}
                  pageSize={PAGE_SIZE}
                  onChange={(next) => {
                    onPage(next)
                    top.current?.scrollIntoView?.({ block: 'start' })
                  }}
                />
              </HStack>
            )}
          </VStack>
        )
      }}
    </QueryView>
  )
}
