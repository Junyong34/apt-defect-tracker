import { afterAll } from 'vitest'
import { describeMemberContract } from '../../src/api/memberContract'
import { closeAll, createWorld } from './local'

describeMemberContract('실제 Supabase', createWorld)
afterAll(closeAll)
