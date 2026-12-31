import { PLAN_TYPES, type PlanType, type UnitRequest } from '../../domain/types'

export type UnitDraft = { dong: string; ho: string; planType: string }
export const emptyUnit: UnitDraft = { dong: '', ho: '', planType: '' }

export const isUnitFilled = (unit: UnitDraft) => unit.dong !== '' && unit.ho !== '' && unit.planType !== ''
export const toUnitRequest = (unit: UnitDraft): UnitRequest => ({
  dong: Number(unit.dong),
  ho: Number(unit.ho),
  planType: PLAN_TYPES.find((type): type is PlanType => type === unit.planType) ?? null,
  mirrored: null,
})
