// DB 내용을 파일 하나로 떠내고, 빈 DB에 되돌린다. 표의 모양은 supabase/migrations에 있으므로 내용만 담는다.
import { once } from 'node:events'
import { createReadStream, createWriteStream } from 'node:fs'
import { open, rename, rm } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip } from 'node:zlib'
import type { Sql } from 'postgres'

type Header = { format: 1; createdAt: string; migrations: string[] }
type TableHead = { schema: string; table: string; columns: string[] }
export type Counts = Record<string, number>

const END = '\\.'
/** 로그인에 필요한 것만. 로그인 상태(sessions)는 담지 않으므로 복구하면 모두 다시 로그인한다. */
const AUTH_TABLES = ['users', 'identities']
/** 접속 횟수 제한용 기록. IP가 들어 있고 복구할 이유가 없다. */
const SKIPPED = ['private.lookup_hits', 'private.quick_tries']

/** supabase/migrations가 처음 내용을 넣는 표. 복구할 때는 백업에 든 내용으로 바꾼다. */
const SEEDED = ['private.contacts']

async function listTables(sql: Sql): Promise<TableHead[]> {
  // 앱의 표는 이름을 적어 두지 않고 모두 찾는다. 표를 추가해도 백업에서 빠지지 않는다. 계산되는 열은 넣을 수 없어 뺀다.
  return sql<TableHead[]>`
    select n.nspname as schema, c.relname as table, array_agg(a.attname::text order by a.attnum) as columns
    from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid
    where c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
      and (n.nspname in ('private', 'public') or (n.nspname = 'auth' and c.relname in ${sql(AUTH_TABLES)}))
      and n.nspname || '.' || c.relname not in ${sql(SKIPPED)}
    group by 1, 2 order by n.nspname = 'auth' desc, 1, 2`
}
const migrationsOf = async (sql: Sql) =>
  (await sql<{ version: string }[]>`select version from supabase_migrations.schema_migrations order by version`).map((row) => row.version)

/** 줄 단위로 읽는다. readline은 U+2028도 줄바꿈으로 봐서 글 내용이 깨질 수 있다. */
async function* readLines(file: string): AsyncGenerator<Buffer> {
  const source = createReadStream(file)
  const unzipped = createGunzip()
  const done = pipeline(source, unzipped)
  done.catch(() => {}) // 잘린 파일의 오류는 아래 for await에서 난다.
  let rest: Buffer[] = []
  for await (const chunk of unzipped as AsyncIterable<Buffer>) {
    let from = 0
    for (let at = chunk.indexOf(10); at >= 0; at = chunk.indexOf(10, from)) {
      yield Buffer.concat([...rest, chunk.subarray(from, at)])
      rest = []
      from = at + 1
    }
    rest.push(chunk.subarray(from))
  }
  await done
  if (rest.some((part) => part.length > 0)) throw new Error('백업 파일이 중간에 끊겼습니다.')
}

type Item = { header: Header } | { table: TableHead } | { row: Buffer }
/** 파일을 끝까지 읽고, 적힌 줄 수와 실제 줄 수가 다르면 오류를 낸다. */
async function* readItems(file: string): AsyncGenerator<Item> {
  const counts: Counts = {}
  let step: 'header' | 'table' | 'rows' | 'end' = 'header'
  let name = ''
  for await (const line of readLines(file)) {
    if (step === 'end') throw new Error('백업 파일의 끝이 올바르지 않습니다.')
    if (step === 'rows') {
      if (line.length === END.length && line.toString() === END) step = 'table'
      else {
        counts[name]++
        yield { row: line }
      }
      continue
    }
    const value = JSON.parse(line.toString())
    if (step === 'header') {
      if (value.format !== 1) throw new Error('이 도구로 만든 백업 파일이 아닙니다.')
      step = 'table'
      yield { header: value }
    } else if (value.counts) {
      if (JSON.stringify(value.counts) !== JSON.stringify(counts)) throw new Error('백업 파일의 줄 수가 맞지 않습니다.')
      step = 'end'
    } else {
      name = `${value.schema}.${value.table}`
      counts[name] = 0
      step = 'rows'
      yield { table: value }
    }
  }
  if (step !== 'end') throw new Error('백업 파일이 중간에 끊겼습니다.')
}

/** 끝까지 쓰고 다시 읽어 확인한 뒤에만 `file`이라는 이름을 준다. */
export async function dump(sql: Sql, file: string): Promise<Counts> {
  const partial = `${file}.partial`
  const counts: Counts = {}
  try {
    const gzip = createGzip()
    const saved = pipeline(gzip, createWriteStream(partial, { mode: 0o600 }))
    saved.catch(() => {}) // 오류는 아래 await saved에서 받는다.
    const write = async (data: string | Buffer) => {
      if (!gzip.write(data)) await Promise.race([once(gzip, 'drain'), saved])
    }
    // 한 시점의 내용을 읽기만 한다.
    await sql.begin('isolation level repeatable read read only', async (tx) => {
      const db = tx as unknown as Sql
      const tables = await listTables(db)
      if (!tables.some(({ schema, table }) => schema === 'private' && table === 'units')) throw new Error('하자 관리 사이트의 DB가 아닙니다. 다른 프로젝트의 주소인지 확인해 주세요.')
      const header: Header = { format: 1, createdAt: new Date().toISOString(), migrations: await migrationsOf(db) }
      await write(`${JSON.stringify(header)}\n`)
      for (const { schema, table, columns } of tables) {
        await write(`${JSON.stringify({ schema, table, columns })}\n`)
        let lines = 0
        const rows = await db`copy ${db(schema)}.${db(table)} (${db(columns)}) to stdout`.readable()
        for await (const chunk of rows as AsyncIterable<Buffer>) {
          for (let at = chunk.indexOf(10); at >= 0; at = chunk.indexOf(10, at + 1)) lines++
          await write(chunk)
        }
        await write(`${END}\n`)
        counts[`${schema}.${table}`] = lines
      }
    })
    await write(`${JSON.stringify({ counts })}\n`)
    gzip.end()
    await saved
    const handle = await open(partial, 'r')
    await handle.sync()
    await handle.close()
    for await (const item of readItems(partial)) void item
    await rename(partial, file)
    return counts
  } catch (error) {
    await rm(partial, { force: true })
    throw error
  }
}

/** 표는 만들어져 있고 내용은 없는 DB에 되돌린다. 하나라도 실패하면 아무것도 바뀌지 않는다. */
export async function restore(sql: Sql, file: string): Promise<Counts> {
  // 잘린 파일이면 DB에 손대기 전에 멈춘다.
  for await (const item of readItems(file)) void item
  const counts: Counts = {}
  await sql.begin(async (tx) => {
    const db = tx as unknown as Sql
    // 트리거와 외래 키 검사를 끈다. 켜 두면 복구한 글마다 수정 기록이 새로 생긴다.
    await db`set local session_replication_role = replica`
    let input: NodeJS.WritableStream | undefined
    let finished: Promise<unknown> | undefined
    let current: TableHead | undefined
    const finish = async () => {
      if (!input || !current) return
      input.end()
      await finished
      const { schema, table } = current
      const [{ count }] = await db<{ count: number }[]>`select count(*)::int as count from ${db(schema)}.${db(table)}`
      counts[`${schema}.${table}`] = count
      const serials = await db<{ column: string }[]>`
        select attname as column from pg_attribute where attrelid = ${`${schema}.${table}`}::regclass and attidentity <> ''`
      for (const { column } of serials) {
        await db`select setval(pg_get_serial_sequence(${`${schema}.${table}`}, ${column}), coalesce(max(${db(column)}), 0) + 1, false) from ${db(schema)}.${db(table)}`
      }
      input = undefined
    }
    for await (const item of readItems(file)) {
      if ('header' in item) {
        const target = await migrationsOf(db)
        const missing = item.header.migrations.filter((version) => !target.includes(version))
        if (missing.length > 0) throw new Error(`복구할 DB에 표가 아직 없습니다. 먼저 supabase db push를 하세요. 빠진 것: ${missing.join(', ')}`)
        for (const { schema, table } of await listTables(db)) {
          if (SEEDED.includes(`${schema}.${table}`)) continue
          const [{ used }] = await db<{ used: boolean }[]>`select exists (select from ${db(schema)}.${db(table)}) as used`
          if (used) throw new Error(`${schema}.${table}에 이미 내용이 있습니다. 덮어쓰지 않습니다. 빈 프로젝트에만 복구할 수 있습니다.`)
        }
      } else if ('table' in item) {
        await finish()
        current = item.table
        const { schema, table, columns } = current
        if (SEEDED.includes(`${schema}.${table}`)) await db`truncate ${db(schema)}.${db(table)}`
        input = (await db`copy ${db(schema)}.${db(table)} (${db(columns)}) from stdin`.writable()) as NodeJS.WritableStream
        finished = Promise.race([once(input, 'finish'), once(input, 'close')])
        finished.catch(() => {})
      } else if (!input!.write(Buffer.concat([item.row, Buffer.from('\n')]))) {
        await Promise.race([once(input!, 'drain'), finished])
      }
    }
    await finish()
  })
  return counts
}
