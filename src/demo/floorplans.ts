import type { Floorplan, PlanType, Room } from '../domain/types'

/** 실제 도면은 저장소에 올리지 않는다. private/floorplans/에 두면 이 PC의 미리보기에서만 쓰인다. */
const definitions = import.meta.glob<Omit<Floorplan, 'image' | 'mirroredImage'>>('/private/floorplans/*.json', {
  eager: true,
  import: 'default',
})
const images = import.meta.glob<string>('/private/floorplans/*.{png,jpg}', { eager: true, query: '?url', import: 'default' })

const box = (name: string, x: number, y: number, w: number, h: number): Room => ({ name, rects: [[x, y, x + w, y + h]] })

/** 도면 파일이 없을 때 쓰는 지어낸 배치. 실제 평면과 관계없다. */
const samplePlan: Floorplan = {
  type: '예시',
  width: 800,
  height: 500,
  view: [0, 0, 800, 500],
  image: null,
  mirroredImage: null,
  rooms: [
    box('현관', 10, 10, 120, 110),
    box('현관창고', 130, 10, 90, 110),
    box('욕실1', 220, 10, 110, 110),
    box('발코니(주방)', 330, 10, 110, 110),
    box('주방/식당', 440, 10, 200, 110),
    box('알파룸2', 640, 10, 150, 110),
    box('복도', 10, 120, 430, 60),
    box('거실', 440, 120, 200, 370),
    box('침실3', 10, 180, 215, 310),
    box('침실2', 225, 180, 215, 310),
    box('알파룸1', 640, 120, 75, 80),
    box('파우더룸', 715, 120, 75, 80),
    box('욕실2', 640, 200, 150, 80),
    box('침실1', 640, 280, 150, 130),
    box('발코니(침실1)', 640, 410, 75, 80),
    box('실외기실', 715, 410, 75, 80),
  ],
}

const imageOf = (name: string) => images[`/private/floorplans/${name}.png`] ?? images[`/private/floorplans/${name}.jpg`] ?? null

/** 방 위치까지 잡은 도면은 74A뿐이다. 다른 타입은 가입할 때 방향을 고르는 그림으로만 쓴다. */
export function demoFloorplan(type: PlanType): Floorplan | null {
  const definition = definitions[`/private/floorplans/${type}.json`]
  if (!definition) return type === '74A' ? { ...samplePlan, type } : null
  return {
    ...definition,
    image: imageOf(type),
    mirroredImage: imageOf(`${type}-mirrored`),
  }
}
