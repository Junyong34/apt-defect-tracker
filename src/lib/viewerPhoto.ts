import type { Point } from '../domain/types'

/** 사진은 4:3 틀(400×300) 안에 잘리지 않게 놓이고 동그라미는 그 틀을 기준으로 찍힌다. 이를 원본 사진의 좌표로 바꾼다. */
export function markOnImage(mark: Point, width: number, height: number) {
  const scale = Math.min(400 / width, 300 / height)
  return {
    x: (mark.x * 400 - (400 - width * scale) / 2) / scale,
    y: (mark.y * 300 - (300 - height * scale) / 2) / scale,
    /** 틀에서 1이 원본에서 몇 픽셀인지 */
    unit: 1 / scale,
  }
}

/** 테마 변수를 캔버스가 읽을 수 있는 색으로 바꾼다. */
function colorOf(root: HTMLElement, token: string) {
  const probe = document.createElement('span')
  probe.style.color = `var(${token})`
  root.append(probe)
  const { color } = getComputedStyle(probe)
  probe.remove()
  return color
}

/** 크게 보는 창은 사진을 원래 크기보다 키우지 않는다. 점검 업체 PDF에서 옮긴 작은 사진도 화면을 채우도록 긴 변을 여기까지 늘린다. */
const MIN_SIDE = 1600

/**
 * 크게 보는 창에 넣을 사진의 주소를 만든다. 사진을 읽지 못하면 실패한다.
 * 확대해도 동그라미가 사진과 함께 움직이도록 사진에 그려 넣는다.
 */
export async function viewerPhoto(url: string, mark: Point | null, root: HTMLElement): Promise<string> {
  const image = new Image()
  await new Promise((resolve, reject) => {
    image.onload = resolve
    image.onerror = reject
    image.src = url
  })
  const enlarge = Math.max(1, MIN_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
  if (!mark && enlarge === 1) return url
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.naturalWidth * enlarge)
  canvas.height = Math.round(image.naturalHeight * enlarge)
  const context = canvas.getContext('2d')
  if (!context) return url
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  if (mark) {
    const { x, y, unit } = markOnImage(mark, canvas.width, canvas.height)
    for (const [token, width] of [['--color-on-dark', 11], ['--color-error', 6]] as const) {
      context.beginPath()
      context.arc(x, y, 44 * unit, 0, Math.PI * 2)
      context.lineWidth = width * unit
      context.strokeStyle = colorOf(root, token)
      context.stroke()
    }
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
  return blob ? URL.createObjectURL(blob) : url
}
