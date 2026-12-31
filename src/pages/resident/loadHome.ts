import type { Api } from '../../api/types'

/** 내 호수와 그 호수의 도면 */
export async function loadHome(api: Api) {
  const { unit } = await api.me()
  return { unit, plan: unit?.planType ? await api.floorplan(unit.planType) : null }
}
