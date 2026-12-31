const MAX_SIDE = 1600

export function fitInside(width: number, height: number, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/** 긴 변을 1,600px로 줄여 JPEG로 다시 그린다. 새로 그리므로 촬영 위치 정보가 남지 않는다. */
export async function shrinkPhoto(file: File, maxSide = MAX_SIDE): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const canvas = document.createElement('canvas')
  Object.assign(canvas, fitInside(bitmap.width, bitmap.height, maxSide))
  const context = canvas.getContext('2d')!
  // JPEG에는 투명이 없어 그대로 두면 배경이 검게 나온다.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('사진을 변환하지 못했습니다.'))), 'image/jpeg', 0.82),
  )
}
