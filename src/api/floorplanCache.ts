import type { PlanType } from '../domain/types'

/** 도면 그림. version은 서버가 그림 내용으로 만든 값이다. */
export type PlanImages = { version: string; image: string; mirroredImage: string }

const open = () => caches.open('floorplans')
const keyOf = (type: PlanType) => `/floorplans/${type}`

/**
 * 도면은 거의 바뀌지 않는데 홈을 열 때마다 받으면 무료 전송량을 다 쓴다. 이 기기에 두고 바뀐 때만 다시 받는다.
 * 저장할 수 없는 브라우저(사생활 보호 모드 등)에서는 매번 받는다.
 */
export async function readPlanImages(type: PlanType): Promise<PlanImages | null> {
  try {
    const found = await (await open()).match(keyOf(type))
    return found ? ((await found.json()) as PlanImages) : null
  } catch {
    return null
  }
}

export async function savePlanImages(type: PlanType, images: PlanImages): Promise<void> {
  try {
    await (await open()).put(keyOf(type), new Response(JSON.stringify(images)))
  } catch {
    // 다음에 다시 받으면 된다.
  }
}
