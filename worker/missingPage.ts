/**
 * 다시 배포하면 예전 화면 파일이 없어진다. 배포 전부터 열려 있던 화면은 고친 코드를 받지 못했으므로,
 * 그 화면이 없어진 파일을 찾을 때 새로고침하는 코드를 대신 준다. 1분 안에 또 찾으면 멈춰서 되풀이를 막는다.
 * 새로고침될 때까지 기다리게 두어야 그사이 오류 화면이 뜨지 않는다.
 */
export const RELOAD_SCRIPT = `const key = 'apt-reloaded-by-server'
const last = Number(sessionStorage.getItem(key))
if (Date.now() - last < 60000) throw new Error('새로고침해도 화면 파일이 없습니다.')
sessionStorage.setItem(key, String(Date.now()))
location.reload()
await new Promise(() => {})
export {}
`

/**
 * 관리자 화면 파일만 다룬다(wrangler.jsonc의 run_worker_first). 그 화면으로 옮길 때만 받으므로 적던 글이 날아가지 않는다.
 * 선택 목록처럼 글을 쓰는 중에 받는 파일에는 쓰지 않는다.
 */
export async function adminPage(request: Request, assets: { fetch(request: Request): Promise<Response> }): Promise<Response> {
  const response = await assets.fetch(request)
  // 없는 파일에는 404가 아니라 index.html이 온다.
  if (!response.headers.get('Content-Type')?.startsWith('text/html')) return response
  return new Response(RELOAD_SCRIPT, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
