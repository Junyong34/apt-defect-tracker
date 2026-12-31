import { afterAll } from 'vitest'
import { describeDefectContract } from '../../src/api/defectContract'
import { closeAll, createWorld } from './local'

describeDefectContract('실제 Supabase', createWorld)
afterAll(closeAll)
