import { afterAll } from 'vitest'
import { describeMoveInGuideContract } from '../../src/api/moveInGuideContract'
import { closeAll, createWorld } from './local'

describeMoveInGuideContract('실제 Supabase', createWorld)
afterAll(closeAll)
