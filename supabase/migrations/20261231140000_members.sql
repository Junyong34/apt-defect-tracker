-- 회원, 호수, 권한, 변경 기록.
--
-- 표는 모두 private에 있고 밖에서 직접 읽거나 쓸 수 없다. 화면은 public의 함수만 부른다.
-- 공개 키만 있으면 누구나 public 함수를 직접 부를 수 있으므로, 함수마다 첫 줄에서 권한을 확인한다.
-- 규칙은 src/domain/policy.ts와 같아야 하고, src/api/memberContract.ts가 둘을 같은 시험으로 확인한다.

create schema private;
revoke all on schema private from public;

-- 앞으로 만드는 표와 함수도 grant를 적기 전에는 열리지 않는다.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated, service_role;

-- ── 표 ─────────────────────────────────────────────────

create table private.units (
  id uuid primary key default gen_random_uuid(),
  dong int not null check (dong between 1 and 9999),
  ho int not null check (ho between 1 and 9999),
  plan_type text check (plan_type in ('59A', '59B', '59C', '59D', '59E', '74A', '84A')),
  mirrored boolean not null default false,
  -- 거짓이면 방향은 배치도를 보고 한 추정이다.
  orientation_checked boolean not null default false,
  unique (dong, ho)
);

create table private.members (
  -- 계정을 지우면 기록의 주인을 알 수 없게 되므로 회원이 남아 있는 동안 막는다.
  uid uuid primary key references auth.users (id) on delete restrict,
  name text not null,
  relation text not null check (relation in ('소유자', '배우자', '가족', '세입자')),
  role text not null default 'resident' check (role in ('resident', 'admin', 'superAdmin')),
  approval text not null default 'pending' check (approval in ('pending', 'approved', 'rejected', 'suspended')),
  unit_id uuid references private.units (id),
  -- 승인을 기다리는 호수 {dong, ho, planType, mirrored}
  unit_request jsonb,
  reason text not null default '',
  requested_on date not null default (now() at time zone 'Asia/Seoul')::date,
  -- 승인되지 않은 사람에게 역할이나 호수가 남아 있지 않게 한다. 정지는 풀면 되돌아가야 해서 뺀다.
  check (approval in ('approved', 'suspended') or (role = 'resident' and unit_id is null))
);
create index on private.members (unit_id);

create table private.logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_uid uuid,
  actor text not null,
  action text not null,
  target text not null,
  target_uid uuid,
  reason text not null default ''
);

-- 로그인 전 호수 조회의 횟수 제한. 10분이 지난 줄은 다음 조회 때 지운다.
create table private.lookup_hits (
  ip text not null,
  minute timestamptz not null,
  hits int not null,
  primary key (ip, minute)
);

-- 규칙을 하나도 만들지 않았으므로, 실수로 grant를 주더라도 아무 행도 나오지 않는다.
alter table private.units enable row level security;
alter table private.members enable row level security;
alter table private.logs enable row level security;
alter table private.lookup_hits enable row level security;

-- ── 안에서만 쓰는 함수 ────────────────────────────────

-- PT로 시작하는 코드는 Data API가 그대로 HTTP 상태로 바꾼다. 화면은 코드로 종류를 구분한다.
create function private.fail(status int, message text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'PT' || status, message = message;
end $$;

create function private.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Seoul')::date $$;

create function private.trimmed(value text) returns text
language sql immutable set search_path = '' as $$ select regexp_replace(coalesce(value, ''), '^\s+|\s+$', '', 'g') $$;

/* 로그인한 사람의 회원 정보. 요청에 담긴 값이 아니라 토큰의 uid로만 찾고, 역할과 승인은 매번 표에서 읽는다.
   needs: member(이메일 인증), resident(승인됨), admin, superAdmin */
create function private.require_level(needs text) returns private.members
language plpgsql set search_path = '' as $$
declare
  me uuid := auth.uid();
  account record;
  actor private.members;
begin
  -- 로그아웃하거나 비밀번호를 바꾸면 세션이 사라진다. 남아 있는 토큰을 만료 전에도 막는다.
  select u.email_confirmed_at, u.banned_until into account
  from auth.users u
  join auth.sessions s on s.user_id = u.id
  where u.id = me and s.id = (auth.jwt() ->> 'session_id')::uuid and u.deleted_at is null;
  if not found then
    perform private.fail(401, '로그인이 필요합니다.');
  end if;
  if account.email_confirmed_at is null or account.banned_until > now() then
    perform private.fail(403, '권한이 없습니다.');
  end if;

  select * into actor from private.members m where m.uid = me;
  if needs = 'member' then
    return actor;
  end if;
  if (actor.approval = 'approved' and case needs
    when 'resident' then true
    when 'admin' then actor.role in ('admin', 'superAdmin')
    when 'superAdmin' then actor.role = 'superAdmin'
  end) is not true then
    perform private.fail(403, '권한이 없습니다.');
  end if;
  return actor;
end $$;

/* 회원을 바꾸는 일은 한 번에 하나씩 한다. 두 최고 관리자가 동시에 서로를 내리면 아무도 남지 않는다.
   권한은 차례를 얻은 뒤에 읽어야 방금 바뀐 값을 본다. */
create function private.begin_change(needs text) returns private.members
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7461);
  return private.require_level(needs);
end $$;

create function private.is_confirmed(uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select from auth.users u where u.id = is_confirmed.uid and u.email_confirmed_at is not null)
$$;

create function private.unit_json(target private.units) returns jsonb
language sql immutable set search_path = '' as $$
  select case when target.id is not null then jsonb_build_object(
    'id', target.id, 'dong', target.dong, 'ho', target.ho, 'planType', target.plan_type,
    'mirrored', target.mirrored, 'isOrientationChecked', target.orientation_checked) end
$$;

create function private.member_json(target private.members) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'uid', target.uid,
    'email', (select u.email from auth.users u where u.id = target.uid),
    'name', target.name,
    'relation', target.relation,
    'role', target.role,
    'approval', target.approval,
    'emailVerified', private.is_confirmed(target.uid),
    'unitRequest', target.unit_request,
    'reason', target.reason,
    'requestedOn', target.requested_on,
    'unit', (select private.unit_json(u) from private.units u where u.id = target.unit_id))
$$;

/* 허용한 항목만 골라 새로 만든다. 섞여 온 역할이나 승인 값은 여기서 버려진다. */
create function private.parse_request(raw jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  want_dong int;
  want_ho int;
begin
  if coalesce(raw ->> 'dong', '') !~ '^[1-9]\d{0,3}$' or coalesce(raw ->> 'ho', '') !~ '^[1-9]\d{0,3}$' then
    perform private.fail(400, '동과 호를 숫자로 적어 주세요.');
  end if;
  want_dong := (raw ->> 'dong')::int;
  want_ho := (raw ->> 'ho')::int;
  if (raw ->> 'planType') not in ('59A', '59B', '59C', '59D', '59E', '74A', '84A') then
    perform private.fail(400, '평면 타입을 선택해 주세요.');
  end if;
  if not exists (select from private.units u where u.dong = want_dong and u.ho = want_ho) then
    perform private.fail(400, '단지에 없는 동·호수입니다.');
  end if;
  return jsonb_build_object(
    'dong', want_dong, 'ho', want_ho, 'planType', raw ->> 'planType',
    'mirrored', case when jsonb_typeof(raw -> 'mirrored') = 'boolean' then raw -> 'mirrored' end);
end $$;

create function private.require_reason(raw text) returns text
language plpgsql set search_path = '' as $$
declare
  reason text := private.trimmed(raw);
begin
  if reason = '' then
    perform private.fail(400, '사유를 적어 주세요.');
  elsif length(reason) > 200 then
    perform private.fail(400, '사유은(는) 200자까지 쓸 수 있습니다.');
  end if;
  return reason;
end $$;

create function private.write_log(actor private.members, action text, target text, target_uid uuid default null, reason text default '') returns void
language sql set search_path = '' as $$
  insert into private.logs (actor_uid, actor, action, target, target_uid, reason)
  values (actor.uid, coalesce(actor.name, 'DB에서 직접 실행'), action, target, target_uid, reason)
$$;

create function private.log_member(actor private.members, action text, target private.members, reason text default '') returns void
language sql set search_path = '' as $$
  select private.write_log(actor, action, target.name || coalesce(
    (select format(' (%s동 %s호)', u.dong, u.ho) from private.units u where u.id = target.unit_id),
    format(' (%s동 %s호)', target.unit_request ->> 'dong', target.unit_request ->> 'ho'),
    ''), target.uid, reason)
$$;

create function private.find_member(target uuid) returns private.members
language plpgsql set search_path = '' as $$
declare
  member private.members;
begin
  select * into member from private.members m where m.uid = target;
  if not found then
    perform private.fail(404, '없는 회원입니다.');
  end if;
  return member;
end $$;

create function private.can_manage(actor private.members, member private.members) returns boolean
language sql immutable set search_path = '' as $$
  select actor.role = 'superAdmin' or (actor.role = 'admin' and member.role = 'resident')
$$;

create function private.assert_can_manage(actor private.members, member private.members) returns void
language plpgsql set search_path = '' as $$
begin
  if private.can_manage(actor, member) is not true then
    perform private.fail(403, '관리자와 최고 관리자는 최고 관리자만 바꿀 수 있습니다.');
  end if;
end $$;

create function private.assert_can_decide(actor private.members, member private.members) returns void
language plpgsql set search_path = '' as $$
begin
  if (actor.uid <> member.uid) is not true then
    perform private.fail(403, '본인의 신청은 다른 관리자가 처리해야 합니다.');
  end if;
end $$;

create function private.assert_not_last_super(member private.members) returns void
language plpgsql set search_path = '' as $$
begin
  if member.role = 'superAdmin' and member.approval = 'approved' and not exists (
    select from private.members m where m.role = 'superAdmin' and m.approval = 'approved' and m.uid <> member.uid
  ) then
    perform private.fail(409, '마지막 최고 관리자의 권한은 거둘 수 없습니다. 다른 최고 관리자를 먼저 지정해 주세요.');
  end if;
end $$;

/* 이메일을 인증한 사람이 처음 들어오면 회원으로 접수한다. 인증하지 않은 가입은 표에 남지 않는다.
   가입할 때 적은 값(user_metadata)은 본인이 언제든 바꿀 수 있으므로 이때 한 번, 신청 내용으로만 쓴다. */
create function private.register() returns void
language plpgsql set search_path = '' as $$
declare
  meta jsonb;
  request jsonb;
begin
  if exists (select from private.members m where m.uid = auth.uid()) then
    return;
  end if;
  select u.raw_user_meta_data into meta from auth.users u where u.id = auth.uid();
  begin
    request := private.parse_request(meta -> 'unit');
  exception when sqlstate 'PT400' then
    request := null; -- 화면에서 동·호수를 다시 묻는다.
  end;
  insert into private.members (uid, name, relation, unit_request)
  values (
    auth.uid(),
    -- 줄바꿈이나 보이지 않는 글자로 관리자 화면의 이름을 꾸미지 못하게 지운다.
    coalesce(nullif(left(private.trimmed(regexp_replace(meta ->> 'name', '[\x01-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]', '', 'g')), 40), ''), '이름 없음'),
    case when meta ->> 'relation' in ('소유자', '배우자', '가족', '세입자') then meta ->> 'relation' else '가족' end,
    request)
  on conflict (uid) do nothing;
end $$;

-- ── 화면이 부르는 함수 ────────────────────────────────

create function public.me() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('member');
begin
  if actor.uid is null then
    perform private.register();
    actor := private.require_level('member');
  end if;
  return private.member_json(actor);
end $$;

/* 로그인 전에도 쓴다. 단지에 있는 호수인지와 평면 타입만 알려준다.
   없는 호수에서 오류를 내면 횟수 기록까지 취소되므로 null을 돌려준다. */
create function public.lookup_unit(dong int, ho int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  headers jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  client_ip text := left(coalesce(headers ->> 'cf-connecting-ip', headers ->> 'x-real-ip', 'unknown'), 64);
  used int;
begin
  delete from private.lookup_hits h where h.minute < now() - interval '10 minutes';
  insert into private.lookup_hits as h (ip, minute, hits) values (client_ip, date_trunc('minute', now()), 1)
  on conflict (ip, minute) do update set hits = h.hits + 1
  returning h.hits into used;
  if used > 30 then
    perform private.fail(429, '짧은 시간에 너무 많이 조회했습니다. 1분 뒤에 다시 시도해 주세요.');
  end if;
  return (select jsonb_build_object('planType', u.plan_type) from private.units u where u.dong = lookup_unit.dong and u.ho = lookup_unit.ho);
end $$;

create function public.request_unit(request jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_change('member');
begin
  if actor.uid is null then
    perform private.register();
    actor := private.require_level('member');
  end if;
  if actor.approval = 'suspended' then
    perform private.fail(403, '정지된 계정은 신청할 수 없습니다.');
  end if;
  -- 승인된 회원은 새 호수가 승인될 때까지 기존 호수만 쓴다.
  update private.members m set
    unit_request = private.parse_request(request),
    requested_on = private.today(),
    approval = case when m.approval = 'rejected' then 'pending' else m.approval end,
    reason = case when m.approval = 'rejected' then '' else m.reason end
  where m.uid = actor.uid;
end $$;

create function public.household() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('resident');
begin
  return (
    select coalesce(jsonb_agg(format('%s (%s)', m.name, m.relation) order by m.requested_on, m.uid), '[]')
    from private.members m where m.unit_id = actor.unit_id and m.approval = 'approved');
end $$;

create function public.admin_summary() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_level('admin');
  return jsonb_build_object(
    'waitingMembers', (select count(*) from private.members m where m.unit_request is not null and m.approval in ('pending', 'approved') and private.is_confirmed(m.uid)),
    'uncheckedUnits', (select count(*) from private.units u where not u.orientation_checked));
end $$;

create function public.admin_members() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('admin');
begin
  return (
    select coalesce(jsonb_agg(private.member_json(m) || jsonb_build_object(
      'requestedUnit', private.unit_json(asked),
      'sameUnitNames', (
        select coalesce(jsonb_agg(format('%s (%s)', o.name, o.relation) order by o.requested_on, o.uid), '[]')
        from private.members o
        where o.uid <> m.uid and o.approval = 'approved' and o.unit_id = case when m.unit_request is null then m.unit_id else asked.id end),
      'canDecide', actor.uid <> m.uid,
      'canManage', private.can_manage(actor, m)
    ) order by m.requested_on, m.uid), '[]')
    from private.members m
    left join private.units asked on asked.dong = (m.unit_request ->> 'dong')::int and asked.ho = (m.unit_request ->> 'ho')::int
    where private.is_confirmed(m.uid));
end $$;

/* seen은 관리자가 화면에서 본 신청이다. 검토하는 사이 신청한 사람이 호수를 바꾸면 승인하지 않는다. */
create function public.admin_approve_member(target uuid, seen jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_change('admin');
  member private.members := private.find_member(target);
  request jsonb := member.unit_request;
  unit private.units;
begin
  perform private.assert_can_decide(actor, member);
  if request is null or member.approval = 'suspended' or not private.is_confirmed(target) then
    perform private.fail(409, '승인할 신청이 없습니다.');
  end if;
  if request is distinct from seen then
    perform private.fail(409, '검토하는 사이 신청 내용이 바뀌었습니다. 새 내용을 다시 확인해 주세요.');
  end if;
  -- 신청한 사람이 고른 값으로 이미 확인된 평면을 바꾸지 않는다. 비어 있는 값만 채운다.
  update private.units u set
    plan_type = coalesce(u.plan_type, request ->> 'planType'),
    mirrored = case when u.orientation_checked then u.mirrored else coalesce((request ->> 'mirrored')::boolean, u.mirrored) end,
    orientation_checked = u.orientation_checked or request ->> 'mirrored' is not null
  where u.dong = (request ->> 'dong')::int and u.ho = (request ->> 'ho')::int
  returning * into unit;
  if not found then
    perform private.fail(409, '단지에 없는 동·호수입니다.');
  end if;
  update private.members m set approval = 'approved', unit_id = unit.id, unit_request = null, reason = ''
  where m.uid = target returning * into member;
  perform private.log_member(actor, '가입 승인', member);
end $$;

create function public.admin_reject_member(target uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_change('admin');
  member private.members := private.find_member(target);
  why text;
begin
  perform private.assert_can_decide(actor, member);
  why := private.require_reason(reason);
  -- 정지된 회원을 반려로 바꾸면 다시 신청할 수 있게 되어 정지가 풀린 것과 같다.
  if member.unit_request is null or member.approval = 'suspended' then
    perform private.fail(409, '반려할 신청이 없습니다.');
  end if;
  perform private.log_member(actor, '신청 반려', member, why);
  -- 이미 승인된 회원의 호수 변경 신청이면 기존 권한은 그대로 둔다.
  update private.members m set
    approval = case when m.approval = 'approved' then 'approved' else 'rejected' end,
    unit_request = case when m.approval = 'approved' then null else m.unit_request end,
    reason = why
  where m.uid = target;
end $$;

create function public.admin_suspend_member(target uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_change('admin');
  member private.members := private.find_member(target);
  why text;
begin
  perform private.assert_can_manage(actor, member);
  why := private.require_reason(reason);
  if member.approval <> 'approved' then
    perform private.fail(409, '승인된 회원만 정지할 수 있습니다.');
  end if;
  perform private.assert_not_last_super(member);
  update private.members m set approval = 'suspended', reason = why where m.uid = target;
  perform private.log_member(actor, '일시 정지', member, why);
end $$;

create function public.admin_restore_member(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_change('admin');
  member private.members := private.find_member(target);
begin
  perform private.assert_can_manage(actor, member);
  if member.approval <> 'suspended' then
    perform private.fail(409, '정지된 회원이 아닙니다.');
  end if;
  update private.members m set approval = 'approved', reason = '' where m.uid = target;
  perform private.log_member(actor, '정지 해제', member);
end $$;

create function public.admin_move_out_member(target uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_change('admin');
  member private.members := private.find_member(target);
  why text;
begin
  perform private.assert_can_manage(actor, member);
  why := private.require_reason(reason);
  perform private.assert_not_last_super(member);
  if member.unit_id is null then
    perform private.fail(409, '연결된 호수가 없습니다.');
  end if;
  perform private.log_member(actor, '이사 처리', member, why);
  -- 관리자 역할을 남겨 두면 나중에 입주민으로 다시 승인할 때 관리자 권한까지 돌아온다.
  update private.members m set approval = 'rejected', role = 'resident', unit_id = null, unit_request = null, reason = why
  where m.uid = target;
end $$;

create function public.admin_set_role(target uuid, role text, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_change('superAdmin');
  member private.members := private.find_member(target);
  labels constant jsonb := '{"resident": "일반", "admin": "관리자", "superAdmin": "최고 관리자"}'::jsonb;
  why text := private.require_reason(reason);
begin
  if role is null or not labels ? role then
    perform private.fail(400, '역할이 올바르지 않습니다.');
  end if;
  if member.approval <> 'approved' then
    perform private.fail(409, '승인된 회원의 역할만 바꿀 수 있습니다.');
  end if;
  if member.role = admin_set_role.role then
    perform private.fail(409, format('이미 %s입니다.', labels ->> role));
  end if;
  perform private.assert_not_last_super(member);
  update private.members m set role = admin_set_role.role where m.uid = target;
  perform private.log_member(actor, format('역할 변경: %s → %s', labels ->> member.role, labels ->> role), member, why);
end $$;

create function public.admin_units() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_level('admin');
  return (select coalesce(jsonb_agg(private.unit_json(u) order by u.dong, u.ho), '[]') from private.units u);
end $$;

/* whole_line이면 같은 동 같은 라인(호수 끝 두 자리)의 모든 층에 적용한다. */
create function public.admin_set_unit_plan(target uuid, plan_type text, mirrored boolean, whole_line boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_change('admin');
  unit private.units;
  changed int;
begin
  select * into unit from private.units u where u.id = target;
  if not found or plan_type is null or plan_type not in ('59A', '59B', '59C', '59D', '59E', '74A', '84A') then
    perform private.fail(400, '호수나 평면 타입이 올바르지 않습니다.');
  end if;
  update private.units u set
    plan_type = admin_set_unit_plan.plan_type,
    mirrored = coalesce(admin_set_unit_plan.mirrored, false),
    orientation_checked = true
  where u.id = unit.id or (whole_line is true and u.dong = unit.dong and u.ho % 100 = unit.ho % 100);
  get diagnostics changed = row_count;
  perform private.write_log(actor, '평면 타입 변경',
    case when whole_line then format('%s동 %s호 라인 %s세대', unit.dong, unit.ho % 100, changed) else format('%s동 %s호', unit.dong, unit.ho) end
    || ' ' || plan_type || case when mirrored then ' 반전' else '' end);
end $$;

create function public.admin_logs() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_level('superAdmin');
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id::text, 'at', to_char(l.at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'), 'actor', l.actor,
      'action', l.action, 'target', l.target, 'targetUid', l.target_uid, 'reason', l.reason) order by l.id desc), '[]')
    from private.logs l);
end $$;

-- ── 누가 부를 수 있는지 ───────────────────────────────
-- 여기 없는 함수는 아무도 부르지 못한다. 로그인 전에 열린 것은 lookup_unit 하나다.

revoke execute on all functions in schema private from public, anon, authenticated, service_role;
revoke execute on all functions in schema public from public, anon, authenticated, service_role;

grant execute on function public.lookup_unit(int, int) to anon, authenticated;
grant execute on function
  public.me(),
  public.request_unit(jsonb),
  public.household(),
  public.admin_summary(),
  public.admin_members(),
  public.admin_approve_member(uuid, jsonb),
  public.admin_reject_member(uuid, text),
  public.admin_suspend_member(uuid, text),
  public.admin_restore_member(uuid),
  public.admin_move_out_member(uuid, text),
  public.admin_set_role(uuid, text, text),
  public.admin_units(),
  public.admin_set_unit_plan(uuid, text, boolean, boolean),
  public.admin_logs()
to authenticated;

-- ── 첫 최고 관리자 ────────────────────────────────────

/* 처음에는 승인해 줄 사람이 없으므로 DB에 접속할 수 있는 사람이 한 번 직접 부른다.
   select private.first_super_admin('이메일');
   이메일을 인증하고 사이트에 한 번 로그인해 신청이 접수된 계정만 되고, 최고 관리자가 이미 있으면 거절한다. */
create function private.first_super_admin(account_email text) returns text
language plpgsql set search_path = '' as $$
declare
  member private.members;
  unit private.units;
begin
  perform pg_advisory_xact_lock(7461);
  if exists (select from private.members m where m.role = 'superAdmin') then
    raise exception '최고 관리자가 이미 있습니다. 사이트의 회원 화면에서 지정하세요.';
  end if;
  select m.* into member from private.members m join auth.users u on u.id = m.uid
  where u.email = lower(private.trimmed(account_email)) and u.email_confirmed_at is not null;
  if not found or member.unit_request is null then
    raise exception '신청이 없습니다. 가입하고 이메일을 인증한 뒤 사이트에 로그인했는지 확인하세요.';
  end if;
  select * into unit from private.units u
  where u.dong = (member.unit_request ->> 'dong')::int and u.ho = (member.unit_request ->> 'ho')::int;
  update private.members m set role = 'superAdmin', approval = 'approved', unit_id = unit.id, unit_request = null, reason = ''
  where m.uid = member.uid returning * into member;
  perform private.write_log(null, '첫 최고 관리자 지정', member.name, member.uid);
  return format('%s 님(%s동 %s호)을 최고 관리자로 지정했습니다.', member.name, unit.dong, unit.ho);
end $$;
revoke execute on function private.first_super_admin(text) from public, anon, authenticated, service_role;
