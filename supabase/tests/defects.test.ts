import { afterAll } from 'vitest'
import { describeDefectContract } from '../../src/api/defectContract'
import { createWorld, sql } from './local'

describeDefectContract('실제 Supabase', createWorld)
afterAll(() => sql.end())
