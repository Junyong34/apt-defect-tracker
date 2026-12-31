import { afterAll } from 'vitest'
import { describeMemberContract } from '../../src/api/memberContract'
import { createWorld, sql } from './local'

describeMemberContract('실제 Supabase', createWorld)
afterAll(() => sql.end())
