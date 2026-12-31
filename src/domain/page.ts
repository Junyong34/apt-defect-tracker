/** 관리자 목록 한 쪽의 줄 수. DB의 private.page_size()와 같아야 한다. */
export const PAGE_SIZE = 20

/** 목록에서 한 쪽을 잘라 낸다. 없는 쪽을 물으면 가장 가까운 쪽을 준다. DB의 private.page_at()과 같은 규칙이다. */
export function pageOf<T>(all: T[], asked: number) {
  const page = Math.min(Math.max(asked, 1), Math.max(Math.ceil(all.length / PAGE_SIZE), 1))
  return { rows: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: all.length, page }
}
