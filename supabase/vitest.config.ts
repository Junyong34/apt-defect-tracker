import { defineConfig } from 'vitest/config'

/** 시험용 Supabase(`npx supabase start`)에 실제로 요청하는 시험. 표를 비우고 다시 채우므로 한 번에 하나씩 돌린다. */
export default defineConfig({
  test: { include: ['supabase/tests/**/*.test.ts'], environment: 'node', fileParallelism: false, testTimeout: 20_000 },
})
