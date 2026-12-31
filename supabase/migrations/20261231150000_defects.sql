-- 하자 글: 세대(unit), 아파트 시설(common), 같은 평면 타입(type).
--
-- 표를 새로 만들고 admin_summary만 바꾼다. 이미 있는 회원, 호수, 기록은 건드리지 않는다.
-- 규칙은 src/domain/policy.ts, validate.ts와 같아야 하고, src/api/defectContract.ts가 둘을 같은 시험으로 확인한다.
-- 사진은 아직 받지 않는다. 화면에는 빈 목록을 내려보낸다.

-- ── 표 ─────────────────────────────────────────────────

create table private.defects (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('unit', 'common', 'type')),
  -- 세대 글은 호수마다, 시설 글은 전체에서, 타입 글은 타입마다 1번부터 붙고 바뀌지 않는다.
  no int not null check (no > 0),
  -- 타입 글에서는 글쓴이의 호수. 같은 집을 두 번 세지 않는 데만 쓰고 내려보내지 않는다.
  unit_id uuid references private.units (id),
  author_uid uuid not null references private.members (uid),
  plan_type text check (plan_type in ('59A', '59B', '59C', '59D', '59E', '74A', '84A')),
  space text not null,
  place_detail text not null default '' check (length(place_detail) <= 60),
  part text not null,
  symptom text not null,
  trade text not null default '',
  note text not null default '' check (length(note) <= 1000),
  found_on date not null,
  -- 도면 안의 위치. 기본 방향 기준의 0~1 비율
  pin_x float8 check (pin_x between 0 and 1),
  pin_y float8 check (pin_y between 0 and 1),
  status text not null default 'open' check (status in ('open', 'doing', 'done')),
  review text check (review in ('pending', 'approved', 'rejected')),
  review_reason text not null default '',
  -- '우리 집도 있어요'를 누른 호수. 세대 수만 내려보낸다.
  same_unit_ids uuid[] not null default '{}',
  version int not null default 1,
  created_on date not null default private.today(),
  updated_on date not null default private.today(),
  done_on date,
  -- 글은 지우지 않고 이 표시만 남긴다. 표시가 있으면 되살리기 목록 말고는 어디에도 나오지 않는다.
  deleted_at timestamptz,
  deleted_by uuid references private.members (uid),
  check ((unit_id is null) = (scope = 'common')),
  check ((plan_type is not null) = (scope = 'type')),
  check ((review is null) = (scope = 'unit')),
  check ((status = 'done') = (done_on is not null)),
  check ((pin_x is null) = (pin_y is null)),
  check ((deleted_at is null) = (deleted_by is null))
);
create unique index on private.defects (unit_id, no) where scope = 'unit';
create unique index on private.defects (no) where scope = 'common';
create unique index on private.defects (plan_type, no) where scope = 'type';
create index on private.defects (author_uid);

-- 누가 언제 무엇을 바꿨는지. 용량을 아끼려고 바뀐 항목의 이전 값만 남긴다. 새로 등록한 줄은 old가 null이다.
create table private.defect_changes (
  id bigint generated always as identity primary key,
  defect_id uuid not null references private.defects (id),
  at timestamptz not null default now(),
  actor_uid uuid,
  old jsonb
);
create index on private.defect_changes (defect_id);
create index on private.defect_changes (actor_uid, at);

alter table private.defects enable row level security;
alter table private.defect_changes enable row level security;

/* 함수에 실수가 있어도 글이 지워지거나 주인, 번호, 등록일이 바뀌지 않게 표에서 한 번 더 막는다. */
create function private.guard_defect() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception '하자 글은 지우지 않고 deleted_at만 채웁니다.';
  end if;
  if (new.id, new.scope, new.no, new.unit_id, new.author_uid, new.plan_type, new.created_on)
    is distinct from (old.id, old.scope, old.no, old.unit_id, old.author_uid, old.plan_type, old.created_on) then
    raise exception '하자 글의 주인, 번호, 등록일은 바꿀 수 없습니다.';
  end if;
  return new;
end $$;
create trigger guard before update or delete on private.defects
for each row execute function private.guard_defect();

create function private.record_defect_change() returns trigger
language plpgsql set search_path = '' as $$
declare
  before jsonb;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(o.key, o.value) into before
    from jsonb_each(to_jsonb(old)) o
    where o.key not in ('version', 'updated_on', 'same_unit_ids') and o.value is distinct from to_jsonb(new) -> o.key;
    if before is null then
      return null;
    end if;
  end if;
  insert into private.defect_changes (defect_id, actor_uid, old) values (new.id, auth.uid(), before);
  return null;
end $$;
create trigger record_change after insert or update on private.defects
for each row execute function private.record_defect_change();

-- ── 누가 무엇을 할 수 있는지 ──────────────────────────
-- src/domain/policy.ts의 같은 이름 규칙. actor는 require_level을 통과해 승인된 사람이어야 한다.

create function private.is_own_unit(actor private.members, d private.defects) returns boolean
language sql immutable set search_path = '' as $$
  select (d.scope = 'unit' and d.unit_id = actor.unit_id) is true
$$;

/* my_type은 가입할 때 고른 값이 아니라 연결된 호수에 저장된 타입이다. */
create function private.my_type(actor private.members) returns text
language sql stable set search_path = '' as $$
  select u.plan_type from private.units u where u.id = actor.unit_id
$$;

create function private.can_read(actor private.members, my_type text, d private.defects) returns boolean
language sql immutable set search_path = '' as $$
  select (d.deleted_at is null and case
    -- 남의 집 하자는 최고 관리자만 본다. 관리자는 공용부 글만 승인하려고 본다.
    when d.scope = 'unit' then actor.role = 'superAdmin' or private.is_own_unit(actor, d)
    else actor.role in ('admin', 'superAdmin') or d.author_uid = actor.uid
      or (d.review = 'approved' and (d.scope = 'common' or d.plan_type = my_type))
  end) is true
$$;

create function private.can_edit(actor private.members, d private.defects) returns boolean
language sql immutable set search_path = '' as $$
  select (d.deleted_at is null and (private.is_own_unit(actor, d) or (d.scope <> 'unit' and d.author_uid = actor.uid))) is true
$$;

create function private.can_set_status(actor private.members, d private.defects) returns boolean
language sql immutable set search_path = '' as $$
  select (d.deleted_at is null and (private.is_own_unit(actor, d)
    or (d.scope = 'common' and d.review = 'approved' and actor.role in ('admin', 'superAdmin')))) is true
$$;

create function private.can_mark_same(actor private.members, my_type text, d private.defects) returns boolean
language sql immutable set search_path = '' as $$
  select (d.deleted_at is null and d.scope = 'type' and d.review = 'approved' and d.plan_type = my_type and d.unit_id <> actor.unit_id) is true
$$;

/* 지우기와 되살리기. 공용부 글은 공개되기 전의 글쓴이만 지운다. 관리자라는 이유로는 못 한다. */
create function private.owns_for_delete(actor private.members, d private.defects) returns boolean
language sql immutable set search_path = '' as $$
  select (private.is_own_unit(actor, d) or (d.scope <> 'unit' and d.author_uid = actor.uid and d.review <> 'approved')) is true
$$;

-- ── 안에서만 쓰는 함수 ────────────────────────────────

/* 글을 쓰는 일의 첫 줄. 한 사람의 쓰기는 차례로 처리하고, 짧은 시간에 되풀이하면 막는다.
   무료 DB는 500MB라 한 계정이 채워 버릴 수 있다. */
create function private.begin_write(needs text) returns private.members
language plpgsql set search_path = '' as $$
declare
  actor private.members := private.require_level(needs);
begin
  perform pg_advisory_xact_lock(hashtextextended('writer ' || actor.uid, 0));
  if (select count(*) from private.defect_changes c where c.actor_uid = actor.uid and c.at > now() - interval '10 minutes') >= 100
    or (select count(*) from private.defect_changes c where c.actor_uid = actor.uid and c.at > now() - interval '1 day') >= 500 then
    perform private.fail(429, '짧은 시간에 너무 많이 바꿨습니다. 잠시 뒤 다시 시도해 주세요.');
  end if;
  return actor;
end $$;

/* 화면으로 내려보낼 항목만 고른다. 글쓴이 계정, 타입 글의 호수, 동의한 호수는 담지 않는다. */
create function private.defect_json(actor private.members, my_type text, d private.defects) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', d.id, 'scope', d.scope, 'no', d.no, 'planType', d.plan_type,
    'space', d.space, 'placeDetail', d.place_detail, 'part', d.part, 'symptom', d.symptom, 'trade', d.trade, 'note', d.note,
    'foundOn', d.found_on,
    'pin', case when d.pin_x is not null then jsonb_build_object('x', d.pin_x, 'y', d.pin_y) end,
    'photos', '[]'::jsonb,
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

/* 없는 글과 볼 수 없는 글에 똑같이 답한다. id 모양이 이상해도 마찬가지다. */
create function private.no_defect() returns void
language sql set search_path = '' as $$ select private.fail(404, '없는 글입니다.') $$;

/* 권한은 부르는 쪽이 확인한다. 바꾸려고 읽을 때는 줄을 잠가, 검토와 수정이 겹쳐도 최신 값으로 판단한다. */
create function private.find_defect(target text, for_change boolean) returns private.defects
language plpgsql set search_path = '' as $$
declare
  d private.defects;
begin
  if target ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    if for_change then
      select * into d from private.defects x where x.id = target::uuid for update;
    else
      select * into d from private.defects x where x.id = target::uuid;
    end if;
  end if;
  if d.id is null then
    perform private.no_defect();
  end if;
  return d;
end $$;

create function private.defect_name(d private.defects) returns text
language sql stable set search_path = '' as $$
  select case d.scope
    when 'unit' then (select format('%s동 %s호', u.dong, u.ho) from private.units u where u.id = d.unit_id)
    when 'type' then d.plan_type || ' 타입'
    else '공용부' end || format(' %s번', d.no)
$$;

create function private.input_text(raw jsonb, max_length int, label text) returns text
language plpgsql set search_path = '' as $$
declare
  value text := private.trimmed(raw #>> '{}');
begin
  if jsonb_typeof(raw) is distinct from 'string' then
    perform private.fail(400, format('%s 값이 올바르지 않습니다.', label));
  end if;
  if length(value) > max_length then
    perform private.fail(400, format('%s은(는) %s자까지 쓸 수 있습니다.', label, max_length));
  end if;
  return value;
end $$;

create function private.input_choice(raw jsonb, options text[], label text) returns text
language plpgsql set search_path = '' as $$
begin
  if (jsonb_typeof(raw) = 'string' and raw #>> '{}' = any (options)) is not true then
    perform private.fail(400, format('%s을(를) 선택해 주세요.', label));
  end if;
  return raw #>> '{}';
end $$;

/* 허용한 항목만 골라 담는다. 섞여 온 호수, 글쓴이, 상태, 번호, 등록일은 여기서 버려진다.
   목록은 src/domain/types.ts와 같아야 한다(supabase/tests가 확인). */
create function private.parse_defect(raw jsonb, scope text) returns private.defects
language plpgsql set search_path = '' as $$
declare
  d private.defects;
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
    if jsonb_typeof(raw -> 'pin') <> 'null' then
      if (jsonb_typeof(raw #> '{pin,x}') = 'number' and jsonb_typeof(raw #> '{pin,y}') = 'number') is not true then
        perform private.fail(400, '표시 위치가 올바르지 않습니다.');
      end if;
      if (raw #>> '{pin,x}')::numeric not between 0 and 1 or (raw #>> '{pin,y}')::numeric not between 0 and 1 then
        perform private.fail(400, '표시 위치가 올바르지 않습니다.');
      end if;
      d.pin_x := (raw #>> '{pin,x}')::float8;
      d.pin_y := (raw #>> '{pin,y}')::float8;
    end if;
  end if;
  if (jsonb_typeof(raw -> 'foundOn') = 'string' and raw ->> 'foundOn' ~ '^\d{4}-\d{2}-\d{2}$') is not true then
    perform private.fail(400, '발견일을 다시 확인해 주세요.');
  end if;
  d.found_on := (raw ->> 'foundOn')::date;
  if d.found_on > private.today() then
    perform private.fail(400, '발견일을 다시 확인해 주세요.');
  end if;
  if raw -> 'photos' is distinct from '[]'::jsonb then
    perform private.fail(400, '사진은 아직 올릴 수 없습니다.');
  end if;
  return d;
end $$;

create function private.create_defect(new_scope text, input jsonb) returns uuid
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
    space, place_detail, part, symptom, trade, note, found_on, pin_x, pin_y)
  values (
    new_scope,
    1 + coalesce(case new_scope
      when 'unit' then (select max(x.no) from private.defects x where x.scope = 'unit' and x.unit_id = home)
      when 'type' then (select max(x.no) from private.defects x where x.scope = 'type' and x.plan_type = my_type)
      else (select max(x.no) from private.defects x where x.scope = 'common') end, 0),
    home, actor.uid,
    case when new_scope = 'type' then my_type end,
    case when new_scope <> 'unit' then 'pending' end,
    d.space, d.place_detail, d.part, d.symptom, d.trade, d.note, d.found_on, d.pin_x, d.pin_y)
  returning id into made;
  return made;
end $$;

-- ── 화면이 부르는 함수: 입주민 ────────────────────────

create function public.create_defect(input jsonb) returns uuid
language sql security definer set search_path = '' as $$ select private.create_defect('unit', input) $$;

create function public.create_common(input jsonb) returns uuid
language sql security definer set search_path = '' as $$ select private.create_defect('common', input) $$;

create function public.create_type(input jsonb) returns uuid
language sql security definer set search_path = '' as $$ select private.create_defect('type', input) $$;

create function public.list_defects() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
  my_type text := private.my_type(actor);
begin
  return (
    select coalesce(jsonb_agg(private.defect_json(actor, my_type, d) order by d.created_on desc, d.no desc), '[]')
    from private.defects d
    where d.scope = 'unit' and d.unit_id = actor.unit_id and private.can_read(actor, my_type, d));
end $$;

create function public.list_common() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
  my_type text := private.my_type(actor);
begin
  return (
    select coalesce(jsonb_agg(private.defect_json(actor, my_type, d) order by d.created_on desc, d.no desc), '[]')
    from private.defects d
    where d.scope = 'common' and d.review = 'approved' and private.can_read(actor, my_type, d));
end $$;

create function public.list_type() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
  my_type text := private.my_type(actor);
begin
  return (
    select coalesce(jsonb_agg(private.defect_json(actor, my_type, d) order by d.created_on desc, d.no desc), '[]')
    from private.defects d
    where d.scope = 'type' and d.review = 'approved' and d.plan_type = my_type and private.can_read(actor, my_type, d));
end $$;

create function public.list_my_posts() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
  my_type text := private.my_type(actor);
begin
  return (
    select coalesce(jsonb_agg(private.defect_json(actor, my_type, d) order by d.created_on desc, d.no desc), '[]')
    from private.defects d
    where d.scope <> 'unit' and d.author_uid = actor.uid and private.can_read(actor, my_type, d));
end $$;

/* 내가 되살릴 수 있는 지운 글 */
create function public.list_deleted() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
  my_type text := private.my_type(actor);
begin
  return (
    select coalesce(jsonb_agg(private.defect_json(actor, my_type, d) order by d.deleted_at desc, d.no desc), '[]')
    from private.defects d
    where d.deleted_at is not null and (d.unit_id = actor.unit_id or d.author_uid = actor.uid) and private.owns_for_delete(actor, d));
end $$;

create function public.get_defect(target text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
  my_type text := private.my_type(actor);
  d private.defects := private.find_defect(target, false);
begin
  if not private.can_read(actor, my_type, d) then
    perform private.no_defect();
  end if;
  return private.defect_json(actor, my_type, d);
end $$;

create function public.update_defect(target text, input jsonb) returns void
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
  -- 공개된 글의 내용을 바꿔치기하지 못하게 다시 승인받는다. 이웃이 동의한 것은 고치기 전 내용이므로 함께 비운다.
  update private.defects x set
    space = parsed.space, place_detail = parsed.place_detail, part = parsed.part, symptom = parsed.symptom, trade = parsed.trade,
    note = parsed.note, found_on = parsed.found_on, pin_x = parsed.pin_x, pin_y = parsed.pin_y,
    updated_on = private.today(), version = x.version + 1,
    review = case when x.scope <> 'unit' then 'pending' end, review_reason = '', same_unit_ids = '{}'
  where x.id = d.id;
end $$;

create function public.set_defect_status(target text, status text) returns void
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
  update private.defects x set
    status = set_defect_status.status,
    done_on = case when set_defect_status.status = 'done' then private.today() end,
    updated_on = private.today()
  where x.id = d.id;
  -- 세대 하자의 상태는 그 집 일이라 관리자의 변경 기록에는 올리지 않는다. 이전 값은 defect_changes에 남는다.
  if d.scope = 'common' then
    perform private.write_log(actor, '처리 상태: ' || (labels ->> status), private.defect_name(d));
  end if;
end $$;

create function public.delete_defect(target text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_write('resident');
  d private.defects := private.find_defect(target, true);
begin
  if d.deleted_at is not null or not private.owns_for_delete(actor, d) then
    perform private.no_defect();
  end if;
  update private.defects x set deleted_at = now(), deleted_by = actor.uid where x.id = d.id;
  perform private.write_log(actor, '글 삭제', private.defect_name(d));
end $$;

create function public.restore_defect(target text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_write('resident');
  d private.defects := private.find_defect(target, true);
begin
  if d.deleted_at is null or not private.owns_for_delete(actor, d) then
    perform private.no_defect();
  end if;
  update private.defects x set deleted_at = null, deleted_by = null where x.id = d.id;
  perform private.write_log(actor, '글 되살리기', private.defect_name(d));
end $$;

/* 사람이 아니라 호수로 세어, 부부가 각자 눌러도 한 세대다. */
create function public.mark_same(target text, has_same boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_write('resident');
  d private.defects := private.find_defect(target, true);
begin
  if not private.can_mark_same(actor, private.my_type(actor), d) then
    perform private.no_defect();
  end if;
  update private.defects x set
    same_unit_ids = array_remove(x.same_unit_ids, actor.unit_id) || case when has_same is true then array[actor.unit_id] else '{}' end
  where x.id = d.id;
end $$;

-- ── 화면이 부르는 함수: 관리자 ────────────────────────

create or replace function public.admin_summary() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_level('admin');
  return jsonb_build_object(
    'waitingMembers', (select count(*) from private.members m where m.unit_request is not null and m.approval in ('pending', 'approved') and private.is_confirmed(m.uid)),
    'uncheckedUnits', (select count(*) from private.units u where not u.orientation_checked),
    'waitingCommon', (select count(*) from private.defects d where d.review = 'pending' and d.deleted_at is null),
    'common', (
      select jsonb_build_object('open', count(*) filter (where d.status = 'open'), 'doing', count(*) filter (where d.status = 'doing'), 'done', count(*) filter (where d.status = 'done'))
      from private.defects d where d.scope = 'common' and d.review = 'approved' and d.deleted_at is null));
end $$;

/* 시설 글과 타입 글. 승인하려고 보는 것이라 관리자도 부른다. */
create function public.admin_common() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('admin');
  my_type text := private.my_type(actor);
begin
  return (
    select coalesce(jsonb_agg(private.defect_json(actor, my_type, d) order by d.created_on desc, d.no desc), '[]')
    from private.defects d
    where d.scope <> 'unit' and private.can_read(actor, my_type, d));
end $$;

/* version은 관리자가 화면에서 본 글의 버전이다. 검토하는 사이 글이 바뀌면 처리하지 않는다. */
create function public.admin_review_common(target text, version int, is_approved boolean, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_write('admin');
  d private.defects := private.find_defect(target, true);
  why text := '';
begin
  if d.scope = 'unit' or d.deleted_at is not null then
    perform private.no_defect();
  end if;
  if d.version is distinct from admin_review_common.version then
    perform private.fail(409, '검토하는 사이 글이 바뀌었습니다. 새 내용을 다시 확인해 주세요.');
  end if;
  if is_approved is not true then
    why := private.require_reason(reason);
  end if;
  update private.defects x set review = case when is_approved is true then 'approved' else 'rejected' end, review_reason = why where x.id = d.id;
  perform private.write_log(actor,
    case when is_approved is true then '공용부 글 승인' when d.review = 'approved' then '공용부 글 공개 취소' else '공용부 글 반려' end,
    private.defect_name(d), null, why);
end $$;

create function public.admin_defects() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('superAdmin');
  my_type text := private.my_type(actor);
begin
  return (
    select coalesce(jsonb_agg(private.defect_json(actor, my_type, d) order by d.created_on desc, d.no desc), '[]')
    from private.defects d
    where d.scope = 'unit' and private.can_read(actor, my_type, d));
end $$;

create function public.admin_stats() returns jsonb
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
      'photoBytes', 0,
      'openByTrade', (select coalesce(jsonb_agg(jsonb_build_object('trade', t.trade, 'count', t.total) order by t.total desc, t.trade), '[]') from per_trade t)));
end $$;

-- ── 누가 부를 수 있는지 ───────────────────────────────

revoke execute on all functions in schema private from public, anon, authenticated, service_role;

grant execute on function
  public.create_defect(jsonb),
  public.create_common(jsonb),
  public.create_type(jsonb),
  public.list_defects(),
  public.list_common(),
  public.list_type(),
  public.list_my_posts(),
  public.list_deleted(),
  public.get_defect(text),
  public.update_defect(text, jsonb),
  public.set_defect_status(text, text),
  public.delete_defect(text),
  public.restore_defect(text),
  public.mark_same(text, boolean),
  public.admin_common(),
  public.admin_review_common(text, int, boolean, text),
  public.admin_defects(),
  public.admin_stats()
to authenticated;
