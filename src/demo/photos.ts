import type { Part, PhotoKind, Symptom } from '../domain/types'

/** 실제 집 사진 대신 쓰는 그림. 하자 위치는 항상 가운데 근처다. */
export function drawPhoto(part: Part, symptom: Symptom, kind: PhotoKind): string {
  const near = kind !== 'far'
  const wall = part === '바닥' ? '#cdb79a' : part === '천장' ? '#f1efe9' : part === '문' || part === '가구' ? '#b99a78' : '#e6e1d6'
  const lines =
    part === '바닥'
      ? Array.from({ length: near ? 4 : 9 }, (_, i) => `<path d="M0 ${i * (near ? 90 : 36)}H400" stroke="#a98f6f" stroke-width="2"/>`).join('')
      : ''
  const room = near
    ? ''
    : `<path d="M0 225H400V300H0z" fill="#b8a184"/><rect x="24" y="50" width="86" height="175" fill="#8f7457"/><circle cx="98" cy="142" r="4" fill="#e9dfcf"/><rect x="292" y="60" width="84" height="80" fill="#cfe3ef" stroke="#fff" stroke-width="6"/>`
  const scale = near ? 2.4 : 0.8
  const shapes: Record<Symptom, string> = {
    찍힘: '<ellipse rx="13" ry="9" fill="#5f5348"/><ellipse cx="-2" cy="-2" rx="7" ry="4" fill="#3d342c"/>',
    긁힘: '<path d="M-28 10L24-12M-20 16L30-4" stroke="#6b5d4e" stroke-width="3" fill="none"/>',
    파손: '<path d="M-22-16L4-22L24-4L12 20L-16 16z" fill="#3d342c"/><path d="M-22-16L-38-26M24-4L40-10M12 20L20 34" stroke="#4d443b" stroke-width="3"/>',
    들뜸: '<path d="M-34 14Q0-26 34 14z" fill="#fff" stroke="#8b8172" stroke-width="2"/>',
    균열: '<path d="M-36-16L-18-4L-8-14L6 6L16-2L36 18" stroke="#4d443b" stroke-width="3" fill="none"/>',
    오염: '<path d="M-26 0Q-16-22 4-14T28 2T2 18T-26 0" fill="#8f7c55" opacity=".7"/>',
    누수: '<path d="M-34-12Q0-30 34-10T14 22T-30 14z" fill="#9c8a63" opacity=".55"/><path d="M0 4V30" stroke="#6f93a8" stroke-width="4"/>',
    '틈·단차': '<path d="M-40-2H40L38 5H-38z" fill="#2f2923"/>',
    '마감 불량': '<path d="M-40-4Q-20-12 0-2T40-6V6Q20 0 0 8T-40 4z" fill="#f4efe6" stroke="#8b8172" stroke-width="2"/>',
    '흔들림·빠짐': '<circle r="14" fill="#c9c2b6" stroke="#6b5d4e" stroke-width="2"/><circle r="5" fill="#2f2923"/>',
    '작동 불량': '<rect x="-16" y="-24" width="32" height="48" rx="4" fill="#39404a"/><circle r="6" fill="#d0463c"/>',
    '물 고임': '<ellipse rx="38" ry="14" fill="#6f93a8" opacity=".6"/>',
    '결로·곰팡이': '<g fill="#3f4a3c" opacity=".75"><circle cx="-18" cy="-4" r="7"/><circle cx="-4" cy="8" r="9"/><circle cx="12" cy="-6" r="6"/><circle cx="24" cy="8" r="5"/></g>',
    기타: '<circle r="12" fill="#5f5348"/>',
  }
  const mark =
    kind === 'done' ? '<path d="M150 150l34 34 66-72" stroke="#2f7d33" stroke-width="14" fill="none"/>' : `<g transform="translate(200 150) scale(${scale})">${shapes[symptom]}</g>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300"><rect width="400" height="300" fill="${wall}"/>${lines}${room}${mark}<text x="12" y="24" font-family="sans-serif" font-size="14" fill="#6a6256">예시 그림</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
