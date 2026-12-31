-- 하자 사진. 파일은 비공개 R2에 두고, 여기에는 누가 올렸고 어느 글에 붙었는지만 적는다.
--
-- 표를 새로 만들고 하자 글에 photos 칸을 더한다. 이미 있는 회원, 호수, 글, 기록은 건드리지 않는다.
-- 파일은 worker/index.ts만 읽고 쓴다. Worker는 비밀 키 없이 요청한 사람의 토큰으로 아래 함수를 부르고, 허락받은 뒤에만 파일을 만진다.
-- 그래서 begin_photo와 finish_photo를 Worker 없이 직접 불러도 파일 없는 자기 사진이 생길 뿐이다.
-- 규칙은 src/domain/validate.ts와 같아야 하고, src/api/photoContract.ts가 둘을 같은 시험으로 확인한다.

-- ── 표 ─────────────────────────────────────────────────

create table private.photos (
  -- R2의 파일 이름이기도 하다.
  id uuid primary key default gen_random_uuid(),
  owner_uid uuid not null references private.members (uid),
  -- 한 번 붙은 글에서 다른 글로 옮기지 못한다. 글에서 빼도 남고, 보여줄지는 글의 photos로 정한다.
  defect_id uuid references private.defects (id),
  bytes int not null check (bytes between 1 and 2000000),
  -- 미리 올려 두고 아직 하자를 정하지 않은 사진
  is_waiting boolean not null,
  -- 파일까지 저장됐는지. 저장하다 실패한 줄도 파일이 남았을 수 있어 용량에는 넣는다.
  is_stored boolean not null default false,
  created_at timestamptz not null default now()
);
create index on private.photos (owner_uid, created_at);
create index on private.photos (defect_id);
alter table private.photos enable row level security;

-- [{id, kind, mark}]. 바꾸기 전 값은 defect_changes에 남는다.
alter table private.defects add column photos jsonb not null default '[]' check (jsonb_typeof(photos) = 'array');

create function private.guard_photo() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception '사진은 지우지 않습니다.';
  end if;
  if (new.id, new.owner_uid, new.bytes, new.created_at) is distinct from (old.id, old.owner_uid, old.bytes, old.created_at)
    or (old.defect_id is not null and new.defect_id is distinct from old.defect_id) then
    raise exception '사진의 주인, 크기, 붙은 글은 바꿀 수 없습니다.';
  end if;
  return new;
end $$;
create trigger guard before update or delete on private.photos
for each row execute function private.guard_photo();

-- ── 안에서만 쓰는 함수 ────────────────────────────────

/* 0~1 비율의 위치. 비어 있으면 null */
create function private.input_point(raw jsonb) returns jsonb
language plpgsql set search_path = '' as $$
begin
  if coalesce(jsonb_typeof(raw), 'null') = 'null' then
    return null;
  end if;
  if (jsonb_typeof(raw -> 'x') = 'number' and jsonb_typeof(raw -> 'y') = 'number') is not true then
    perform private.fail(400, '표시 위치가 올바르지 않습니다.');
  end if;
  if (raw ->> 'x')::numeric not between 0 and 1 or (raw ->> 'y')::numeric not between 0 and 1 then
    perform private.fail(400, '표시 위치가 올바르지 않습니다.');
  end if;
  return jsonb_build_object('x', (raw ->> 'x')::float8, 'y', (raw ->> 'y')::float8);
end $$;

create function private.input_photos(raw jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  item jsonb;
  result jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(raw) is distinct from 'array' or jsonb_array_length(raw) > 5 then
    perform private.fail(400, '사진은 5장까지 올릴 수 있습니다.');
  end if;
  for item in select * from jsonb_array_elements(raw) loop
    if (jsonb_typeof(item -> 'id') = 'string' and private.is_id(item ->> 'id')) is not true then
      perform private.fail(400, '사진이 올바르지 않습니다.');
    end if;
    if exists (select from jsonb_array_elements(result) r where r ->> 'id' = lower(item ->> 'id')) then
      perform private.fail(400, '같은 사진이 두 번 들어 있습니다.');
    end if;
    result := result || jsonb_build_object(
      'id', lower(item ->> 'id'),
      'kind', private.input_choice(item -> 'kind', array['far', 'near', 'done'], '사진 종류'),
      'mark', private.input_point(item -> 'mark'));
  end loop;
  return result;
end $$;

create function private.is_id(value text) returns boolean
language sql immutable set search_path = '' as $$ select value ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' $$;

/* 본인이 올려 아직 어디에도 붙이지 않았거나, 이미 이 글에 붙어 있는 사진만 쓸 수 있다.
   없는 사진과 남의 사진에 똑같이 답한다. 줄을 잠가 두 글에 동시에 붙는 일을 막는다. */
create function private.attach_photos(actor private.members, target uuid, refs jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  ids uuid[] := array(select (r ->> 'id')::uuid from jsonb_array_elements(refs) r);
begin
  perform from private.photos p where p.id = any (ids) order by p.id for update;
  if (select count(*) from private.photos p
    where p.id = any (ids) and p.is_stored and (p.defect_id = target or (p.defect_id is null and p.owner_uid = actor.uid))) <> cardinality(ids) then
    perform private.fail(400, '사진이 올바르지 않습니다.');
  end if;
  update private.photos p set defect_id = target where p.id = any (ids) and p.defect_id is null;
end $$;

-- 아래 세 함수와 update_defect, set_defect_status, admin_stats는 하자 글 파일의 것에서 사진 부분만 바꿨다.

create or replace function private.defect_json(actor private.members, my_type text, d private.defects) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', d.id, 'scope', d.scope, 'no', d.no, 'planType', d.plan_type,
    'space', d.space, 'placeDetail', d.place_detail, 'part', d.part, 'symptom', d.symptom, 'trade', d.trade, 'note', d.note,
    'foundOn', d.found_on,
    'pin', case when d.pin_x is not null then jsonb_build_object('x', d.pin_x, 'y', d.pin_y) end,
    'photos', d.photos,
    'status', d.status, 'review', d.review, 'reviewReason', d.review_reason, 'version', d.version,
    'createdOn', d.created_on, 'updatedOn', d.updated_on, 'doneOn', d.done_on,
    'deletedOn', (d.deleted_at at time zone 'Asia/Seoul')::date,
    'unit', case when d.scope = 'unit' then (select private.unit_json(u) from private.units u where u.id = d.unit_id) end,
    'isMine', d.author_uid = actor.uid,
    'canEdit', private.can_edit(actor, d),
    'canSetStatus', private.can_set_status(actor, d),
    'canDelete', d.deleted_at is null and private.owns_for_delete(actor, d),
    'households', case when d.scope = 'type' then 1 + cardinality(d.same_unit_ids) else 0 end,
    'isMarkedSame', coalesce(actor.unit_id = any (d.same_unit_ids), false),
    'canMarkSame', private.can_mark_same(actor, my_type, d))
$$;

/* 허용한 항목만 골라 담는다. 섞여 온 호수, 글쓴이, 상태, 번호, 등록일은 여기서 버려진다.
   목록은 src/domain/types.ts와 같아야 한다(supabase/tests가 확인). */
create or replace function private.parse_defect(raw jsonb, scope text) returns private.defects
language plpgsql set search_path = '' as $$
declare
  d private.defects;
  pin jsonb;
  trades constant jsonb := '{
    "벽": ["도배", "도장", "타일", "줄눈", "코킹", "전기"],
    "바닥": ["마루", "타일", "줄눈", "코킹"],
    "천장": ["도배", "도장", "전기", "설비"],
    "문": ["문", "창호", "도장", "코킹"],
    "창": ["문", "창호", "도장", "코킹"],
    "가구": ["가구", "코킹"],
    "설비": ["설비", "전기", "코킹"]
  }'::jsonb;
begin
  if jsonb_typeof(raw) is distinct from 'object' then
    perform private.fail(400, '입력 값이 올바르지 않습니다.');
  end if;
  d.part := private.input_choice(raw -> 'part', array(select jsonb_object_keys(trades)), '부위');
  d.symptom := private.input_choice(raw -> 'symptom', array['찍힘', '긁힘', '들뜸', '균열', '오염', '누수', '틈·단차', '작동 불량', '기타'], '증상');
  d.note := private.input_text(raw -> 'note', 1000, '설명');
  if d.symptom = '기타' and d.note = '' then
    perform private.fail(400, '증상이 ''기타''이면 설명을 적어 주세요.');
  end if;
  d.trade := private.input_choice(raw -> 'trade', array(select jsonb_array_elements_text(trades -> d.part)) || array[''], '공종');
  if scope = 'common' then
    d.space := private.input_choice(raw -> 'space', array['주차장', '엘리베이터', '계단·복도', '외벽', '조경', '기타'], '위치');
    d.place_detail := private.input_text(raw -> 'placeDetail', 60, '자세한 위치');
  else
    d.space := private.input_choice(raw -> 'space', array[
      '현관', '현관창고', '복도', '거실', '주방/식당', '침실1', '침실2', '침실3', '알파룸', '알파룸1', '알파룸2', '드레스룸', '파우더룸', '팬트리',
      '다용도실', '욕실1', '욕실2', '발코니', '발코니(주방)', '발코니(침실1)', '실외기실'], '위치');
    d.place_detail := '';
    pin := private.input_point(raw -> 'pin');
    d.pin_x := (pin ->> 'x')::float8;
    d.pin_y := (pin ->> 'y')::float8;
  end if;
  if (jsonb_typeof(raw -> 'foundOn') = 'string' and raw ->> 'foundOn' ~ '^\d{4}-\d{2}-\d{2}$') is not true then
    perform private.fail(400, '발견일을 다시 확인해 주세요.');
  end if;
  d.found_on := (raw ->> 'foundOn')::date;
  if d.found_on > private.today() then
    perform private.fail(400, '발견일을 다시 확인해 주세요.');
  end if;
  d.photos := private.input_photos(raw -> 'photos');
  return d;
end $$;

create or replace function private.create_defect(new_scope text, input jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  actor private.members := private.begin_write('resident');
  my_type text := private.my_type(actor);
  home uuid := case when new_scope <> 'common' then actor.unit_id end;
  d private.defects;
  made uuid;
begin
  if new_scope <> 'common' and home is null then
    perform private.fail(403, '연결된 호수가 없습니다.');
  end if;
  if new_scope = 'type' and my_type is null then
    perform private.fail(403, '평면 타입이 확인된 뒤에 올릴 수 있습니다.');
  end if;
  d := private.parse_defect(input, new_scope);
  -- 같은 번호가 두 번 나오지 않게 번호를 매기는 곳마다 한 명씩 들어온다. 지운 글의 번호도 다시 쓰지 않는다.
  perform pg_advisory_xact_lock(hashtextextended('number ' || new_scope || coalesce(case when new_scope = 'type' then my_type else home::text end, ''), 0));
  insert into private.defects (scope, no, unit_id, author_uid, plan_type, review,
    space, place_detail, part, symptom, trade, note, found_on, pin_x, pin_y, photos)
  values (
    new_scope,
    1 + coalesce(case new_scope
      when 'unit' then (select max(x.no) from private.defects x where x.scope = 'unit' and x.unit_id = home)
      when 'type' then (select max(x.no) from private.defects x where x.scope = 'type' and x.plan_type = my_type)
      else (select max(x.no) from private.defects x where x.scope = 'common') end, 0),
    home, actor.uid,
    case when new_scope = 'type' then my_type end,
    case when new_scope <> 'unit' then 'pending' end,
    d.space, d.place_detail, d.part, d.symptom, d.trade, d.note, d.found_on, d.pin_x, d.pin_y, d.photos)
  returning id into made;
  perform private.attach_photos(actor, made, d.photos);
  return made;
end $$;

-- ── 화면이 부르는 함수 ────────────────────────────────

create or replace function public.update_defect(target text, input jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_write('resident');
  d private.defects := private.find_defect(target, true);
  parsed private.defects;
begin
  if not private.can_edit(actor, d) then
    perform private.no_defect();
  end if;
  parsed := private.parse_defect(input, d.scope);
  perform private.attach_photos(actor, d.id, parsed.photos);
  -- 공개된 글의 내용을 바꿔치기하지 못하게 다시 승인받는다. 이웃이 동의한 것은 고치기 전 내용이므로 함께 비운다.
  update private.defects x set
    space = parsed.space, place_detail = parsed.place_detail, part = parsed.part, symptom = parsed.symptom, trade = parsed.trade,
    note = parsed.note, found_on = parsed.found_on, pin_x = parsed.pin_x, pin_y = parsed.pin_y, photos = parsed.photos,
    updated_on = private.today(), version = x.version + 1,
    review = case when x.scope <> 'unit' then 'pending' end, review_reason = '', same_unit_ids = '{}'
  where x.id = d.id;
end $$;

-- 인자가 하나 늘었다. 두 벌이 남으면 어느 것을 부를지 정하지 못하므로 먼저 지운다. 예전 화면의 요청도 그대로 받는다.
drop function public.set_defect_status(text, text);
create function public.set_defect_status(target text, status text, done_photo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_write('resident');
  d private.defects := private.find_defect(target, true);
  labels constant jsonb := '{"open": "미처리", "doing": "처리 중", "done": "완료"}'::jsonb;
begin
  if not private.can_set_status(actor, d) then
    perform private.no_defect();
  end if;
  if status is null or not labels ? status then
    perform private.fail(400, '처리 상태가 올바르지 않습니다.');
  end if;
  if done_photo is not null then
    if exists (select from jsonb_array_elements(d.photos) p where p ->> 'id' = lower(done_photo)) then
      perform private.fail(400, '이미 붙어 있는 사진입니다.');
    end if;
    d.photos := private.input_photos(d.photos || jsonb_build_object('id', done_photo, 'kind', 'done', 'mark', null));
    perform private.attach_photos(actor, d.id, d.photos);
  end if;
  update private.defects x set
    photos = d.photos,
    status = set_defect_status.status,
    done_on = case when set_defect_status.status = 'done' then private.today() end,
    updated_on = private.today()
  where x.id = d.id;
  -- 세대 하자의 상태는 그 집 일이라 관리자의 변경 기록에는 올리지 않는다. 이전 값은 defect_changes에 남는다.
  if d.scope = 'common' then
    perform private.write_log(actor, '처리 상태: ' || (labels ->> status), private.defect_name(d));
  end if;
end $$;

/* 하자를 정하지 않은 내 사진. 가족에게도 보이지 않는다. */
create function public.list_waiting_photos() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
begin
  return (
    select coalesce(jsonb_agg(p.id order by p.created_at, p.id), '[]')
    from private.photos p where p.owner_uid = actor.uid and p.is_waiting and p.is_stored and p.defect_id is null);
end $$;

/* 목록에서만 뺀다. 파일은 남는다. */
create function public.drop_waiting_photos(ids text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
begin
  update private.photos p set is_waiting = false
  where p.owner_uid = actor.uid and p.is_waiting and p.defect_id is null and p.id::text = any (ids);
end $$;

create or replace function public.admin_stats() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_level('superAdmin');
  return (
    with live as (select * from private.defects d where d.scope = 'unit' and d.deleted_at is null),
    per_unit as (
      select l.unit_id, max(l.created_on) as last_on,
        count(*) filter (where l.status = 'open') as open, count(*) filter (where l.status = 'doing') as doing, count(*) filter (where l.status = 'done') as done
      from live l group by l.unit_id),
    per_trade as (
      select d.trade, count(*) as total from private.defects d
      where d.deleted_at is null and d.status <> 'done' and (d.scope = 'unit' or (d.scope = 'common' and d.review = 'approved'))
      group by d.trade)
    select jsonb_build_object(
      'unitCount', (select count(*) from private.units),
      'unit', (select jsonb_build_object('open', coalesce(sum(p.open), 0), 'doing', coalesce(sum(p.doing), 0), 'done', coalesce(sum(p.done), 0)) from per_unit p),
      'units', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'unit', private.unit_json(u), 'counts', jsonb_build_object('open', p.open, 'doing', p.doing, 'done', p.done), 'lastCreatedOn', p.last_on) order by u.dong, u.ho), '[]')
        from per_unit p join private.units u on u.id = p.unit_id),
      'photoBytes', (select coalesce(sum(p.bytes), 0) from private.photos p),
      'openByTrade', (select coalesce(jsonb_agg(jsonb_build_object('trade', t.trade, 'count', t.total) order by t.total desc, t.trade), '[]') from per_trade t)));
end $$;

-- ── Worker가 부르는 함수 ──────────────────────────────

/* 파일을 저장하기 전에 자리를 잡는다. 한도를 넘으면 여기서 막혀 R2에 아무것도 쓰지 않는다. */
create function public.begin_photo(bytes int, is_waiting boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
  made uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('writer ' || actor.uid, 0));
  if (bytes between 1 and 2000000) is not true then
    perform private.fail(400, '사진 용량이 너무 큽니다.');
  end if;
  if (select count(*) from private.photos p where p.owner_uid = actor.uid and p.created_at > now() - interval '10 minutes') >= 150
    or (select count(*) from private.photos p where p.owner_uid = actor.uid and p.created_at > now() - interval '1 day') >= 300 then
    perform private.fail(429, '짧은 시간에 사진을 너무 많이 올렸습니다. 잠시 뒤 다시 시도해 주세요.');
  end if;
  -- 올리는 중인 사진도 센다. 그러지 않으면 한꺼번에 보내 한도를 넘길 수 있다.
  if begin_photo.is_waiting is true and (
    select count(*) from private.photos p where p.owner_uid = actor.uid and p.is_waiting and p.defect_id is null
      and (p.is_stored or p.created_at > now() - interval '10 minutes')) >= 60 then
    perform private.fail(409, '미리 올려 두는 사진은 60장까지입니다. 먼저 하자를 등록해 주세요.');
  end if;
  -- R2는 무료 10GB를 넘어도 멈추지 않고 요금이 나온다. 9GB에서 새 사진을 막는다.
  perform pg_advisory_xact_lock(hashtextextended('photo storage', 0));
  if (select coalesce(sum(p.bytes), 0) from private.photos p) + begin_photo.bytes > 9000000000 then
    perform private.fail(409, '사진 저장 공간이 가득 차 새 사진을 올릴 수 없습니다. 글은 사진 없이 등록할 수 있습니다. 관리자에게 알려 주세요.');
  end if;
  insert into private.photos (owner_uid, bytes, is_waiting) values (actor.uid, begin_photo.bytes, begin_photo.is_waiting is true)
  returning id into made;
  return made;
end $$;

/* 파일을 다 저장한 뒤에 부른다. 그 전에는 글에 붙이거나 볼 수 없다. */
create function public.finish_photo(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
begin
  update private.photos p set is_stored = true where p.id = target and p.owner_uid = actor.uid and not p.is_stored;
  if not found then
    perform private.fail(404, '없는 사진입니다.');
  end if;
end $$;

/* 이 사람이 볼 수 있는 사진이면 파일 이름을 준다. 없는 사진과 볼 수 없는 사진에 똑같이 답한다. */
create function public.open_photo(target text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
  photo private.photos;
  d private.defects;
begin
  if private.is_id(target) then
    select * into photo from private.photos p where p.id = target::uuid and p.is_stored;
    select * into d from private.defects x where x.id = photo.defect_id;
  end if;
  if (case
    when photo.id is null then false
    when photo.defect_id is null then photo.owner_uid = actor.uid
    -- 글에서 뺀 사진은 글을 볼 수 있는 사람에게도 보여주지 않는다.
    else private.can_read(actor, private.my_type(actor), d) and d.photos @> jsonb_build_array(jsonb_build_object('id', photo.id))
  end) is not true then
    perform private.fail(404, '없는 사진입니다.');
  end if;
  return photo.id;
end $$;

-- ── 누가 부를 수 있는지 ───────────────────────────────

revoke execute on all functions in schema private from public, anon, authenticated, service_role;

grant execute on function
  public.set_defect_status(text, text, text),
  public.list_waiting_photos(),
  public.drop_waiting_photos(text[]),
  public.begin_photo(int, boolean),
  public.finish_photo(uuid),
  public.open_photo(text)
to authenticated;
