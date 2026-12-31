-- 빠른 가입: 이메일 없이 동·호수, 카페 닉네임, 간편번호 6자리로 가입하고 로그인한다.
--
-- 기기마다 Supabase 익명 로그인으로 세션을 만들고, 간편번호가 맞으면 그 기기를 회원에게 연결한다.
-- 간편번호를 Supabase 비밀번호로 쓰지 않는다. 쓰면 로그인 API에 직접 넣어 보며 아래의 시도 제한을 피할 수 있다.
-- 익명 로그인은 공개 키만 있으면 누구나 하므로, 회원에게 연결되지 않은 익명 세션은 아무 권한도 없다.

create extension if not exists pgcrypto with schema extensions;

alter table private.members drop constraint members_relation_check;
alter table private.members add constraint members_relation_check check (relation in ('소유자', '배우자', '가족', '세입자', '카페 닉네임'));

create table private.quick_accounts (
  uid uuid primary key references private.members (uid) on delete restrict,
  -- 신청한 사람이 카페 댓글에 적는 번호. 관리자가 신청과 댓글을 맞춰 보는 데만 쓴다.
  code text not null unique,
  -- 띄어쓰기와 대소문자를 무시한 닉네임
  nick_key text not null,
  pin_hash text not null,
  -- 간편번호를 다시 정하면 1씩 오른다. 그 전에 연결된 기기는 모두 끊긴다.
  pin_version int not null default 1,
  -- 이미 있는 회원의 번호를 다시 정하는 신청이었으면 그 회원. 이 줄은 더 쓰지 않는다.
  merged_into uuid references private.quick_accounts (uid)
);
create index on private.quick_accounts (nick_key);
create index on private.quick_accounts (merged_into);

create table private.quick_devices (
  device_uid uuid primary key references auth.users (id) on delete cascade,
  uid uuid not null references private.quick_accounts (uid),
  pin_version int not null
);
create index on private.quick_devices (uid);

-- 최근 하루의 신청과 틀린 로그인. 없는 회원에 대한 시도도 똑같이 센다.
create table private.quick_tries (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('apply', 'login')),
  target text not null,
  ip text not null
);
create index on private.quick_tries (target, at);
create index on private.quick_tries (ip, at);
create index on private.quick_tries (at);

alter table private.quick_accounts enable row level security;
alter table private.quick_devices enable row level security;
alter table private.quick_tries enable row level security;

-- ── 안에서만 쓰는 함수 ────────────────────────────────

create function private.client_ip() returns text
language sql stable set search_path = '' as $$
  select left(coalesce(h.headers ->> 'cf-connecting-ip', h.headers ->> 'x-real-ip', 'unknown'), 64)
  from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb as headers) h
$$;

/* 보이지 않는 글자를 지운다. 남겨 두면 눈으로는 같은 닉네임을 다른 사람이 쓸 수 있다. */
create function private.clean_nick(raw text) returns text
language plpgsql set search_path = '' as $$
declare
  hidden constant text := '[\x01-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0]';
  nick text := private.trimmed(regexp_replace(normalize(coalesce(raw, ''), nfc), hidden, '', 'g'));
begin
  if nick = '' or length(nick) > 20 then
    perform private.fail(400, '카페 닉네임을 20자 안으로 적어 주세요.');
  end if;
  return nick;
end $$;

create function private.nick_key(nick text) returns text
language sql immutable set search_path = '' as $$ select lower(regexp_replace(normalize(nick, nfkc), '\s', '', 'g')) $$;

/* src/domain/validate.ts의 isWeakPin과 같다(supabase/tests가 확인). */
create function private.is_weak_pin(pin text, dong int, ho int) returns boolean
language sql immutable set search_path = '' as $$
  select pin ~ '^(\d)\1{5}$' or pin ~ '^(\d\d)\1\1$' or pin ~ '^(\d{3})\1$'
    or strpos('012345678901234', pin) > 0 or strpos('987654321098765', pin) > 0
    or pin in ('112233', '223344', '123321', '147258', '258369', '159357', '159753', '258456')
    or (dong > 99 and strpos(pin, dong::text) > 0) or (ho > 99 and strpos(pin, ho::text) > 0)
$$;

/* 익명으로 로그인한 이 기기의 uid. 이메일 계정과 로그아웃한 토큰은 거절한다. */
create function private.quick_device() returns uuid
language plpgsql set search_path = '' as $$
declare
  device uuid;
begin
  select u.id into device
  from auth.users u
  join auth.sessions s on s.user_id = u.id
  where u.id = auth.uid() and s.id = (auth.jwt() ->> 'session_id')::uuid
    and u.is_anonymous and u.deleted_at is null and (u.banned_until > now()) is not true;
  if device is null then
    perform private.fail(401, '로그인이 필요합니다.');
  end if;
  return device;
end $$;

/* 이 기기에 연결된 회원의 uid. 연결이 없거나 간편번호가 바뀌었으면 null */
create function private.linked_uid(device uuid) returns uuid
language sql stable set search_path = '' as $$
  select q.uid from private.quick_devices d join private.quick_accounts q on q.uid = d.uid and q.pin_version = d.pin_version
  where d.device_uid = device
$$;

create function private.is_quick(target uuid) returns boolean
language sql stable set search_path = '' as $$ select exists (select from private.quick_accounts q where q.uid = target) $$;

/* 이 신청이 이미 있는 회원의 것이면 그 회원. 승인되면 새 회원을 만들지 않고 간편번호만 바꾼다. */
create function private.same_quick(member private.members) returns uuid
language sql stable set search_path = '' as $$
  select o.uid
  from private.quick_accounts mine
  join private.quick_accounts other on other.nick_key = mine.nick_key and other.uid <> mine.uid
  join private.members o on o.uid = other.uid and o.approval in ('approved', 'suspended')
  join private.units u on u.id = o.unit_id
  where mine.uid = member.uid and u.dong = (member.unit_request ->> 'dong')::int and u.ho = (member.unit_request ->> 'ho')::int
$$;

/* 간편번호는 이메일보다 약하므로 남의 집을 보거나 승인하는 권한을 주지 않는다. */
create function private.guard_quick_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.role <> 'resident' and private.is_quick(new.uid) then
    perform private.fail(409, '빠른 가입 회원은 관리자로 지정할 수 없습니다. 이메일로 가입한 계정을 지정해 주세요.');
  end if;
  return new;
end $$;
create trigger guard_quick_role before insert or update on private.members
for each row execute function private.guard_quick_role();

-- ── 이미 있는 함수에 빠른 가입을 더한다 ───────────────

/* 회원 파일의 것에 익명 세션을 더했다. 익명 세션은 연결된 회원으로 보고, 연결이 없으면 가장 낮은 단계도 막는다. */
create or replace function private.require_level(needs text) returns private.members
language plpgsql set search_path = '' as $$
declare
  me uuid := auth.uid();
  account record;
  actor private.members;
begin
  -- 로그아웃하거나 비밀번호를 바꾸면 세션이 사라진다. 남아 있는 토큰을 만료 전에도 막는다.
  select u.email_confirmed_at, u.banned_until, u.is_anonymous into account
  from auth.users u
  join auth.sessions s on s.user_id = u.id
  where u.id = me and s.id = (auth.jwt() ->> 'session_id')::uuid and u.deleted_at is null;
  if not found then
    perform private.fail(401, '로그인이 필요합니다.');
  end if;
  if account.banned_until > now() then
    perform private.fail(403, '권한이 없습니다.');
  end if;
  if account.is_anonymous then
    me := private.linked_uid(me);
    if me is null then
      perform private.fail(403, '권한이 없습니다.');
    end if;
  -- 익명 계정에 이메일을 붙여 간편번호와 상관없는 두 번째 로그인을 만들지 못하게 한다.
  elsif account.email_confirmed_at is null or private.is_quick(me) then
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

/* 관리자에게 보이고 승인할 수 있는 신청인지. 빠른 가입은 카페 댓글로 확인하므로 이메일을 보지 않는다. */
create or replace function private.is_confirmed(uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select from auth.users u where u.id = is_confirmed.uid and u.email_confirmed_at is not null and not private.is_quick(u.id))
    or exists (select from private.quick_accounts q where q.uid = is_confirmed.uid and q.merged_into is null)
$$;

create or replace function private.member_json(target private.members) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'uid', target.uid,
    'email', (select nullif(u.email, '') from auth.users u where u.id = target.uid),
    'quickCode', (select q.code from private.quick_accounts q where q.uid = target.uid),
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

/* 바꾼 사람을 기기가 아니라 회원으로 남긴다. 기기로 남기면 기기마다 횟수 제한이 따로 세어진다. */
create or replace function private.record_defect_change() returns trigger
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
  insert into private.defect_changes (defect_id, actor_uid, old) values (new.id, coalesce(private.linked_uid(auth.uid()), auth.uid()), before);
  return null;
end $$;

/* 도면 파일의 것에, 빠른 가입은 승인된 뒤에만 보여주는 조건을 더했다. 신청만으로는 누구인지 확인된 것이 없다. */
create or replace function public.floorplan(plan_type text, known text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('member');
begin
  if actor.approval <> 'approved' and private.is_quick(actor.uid) then
    return null;
  end if;
  return (
    select jsonb_build_object('type', f.plan_type, 'width', f.width, 'height', f.height, 'view', f.view, 'rooms', f.rooms, 'version', f.version)
      || case when f.version is distinct from known then jsonb_build_object(
        'image', translate(encode(f.image, 'base64'), E'\n', ''),
        'mirroredImage', translate(encode(f.mirrored_image, 'base64'), E'\n', '')) else '{}' end
    from private.floorplans f where f.plan_type = floorplan.plan_type);
end $$;

create or replace function public.admin_members() returns jsonb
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
      'resetsPin', m.approval = 'pending' and private.same_quick(m) is not null,
      'canDecide', actor.uid <> m.uid,
      'canManage', private.can_manage(actor, m)
    ) order by m.requested_on, m.uid), '[]')
    from private.members m
    left join private.units asked on asked.dong = (m.unit_request ->> 'dong')::int and asked.ho = (m.unit_request ->> 'ho')::int
    where private.is_confirmed(m.uid));
end $$;

/* 회원 파일의 것에, 같은 호수·같은 닉네임의 빠른 가입 회원이 이미 있을 때를 더했다. */
create or replace function public.admin_approve_member(target uuid, seen jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_change('admin');
  member private.members := private.find_member(target);
  request jsonb := member.unit_request;
  unit private.units;
  existing private.members;
begin
  perform private.assert_can_decide(actor, member);
  if request is null or member.approval = 'suspended' or not private.is_confirmed(target) then
    perform private.fail(409, '승인할 신청이 없습니다.');
  end if;
  if request is distinct from seen then
    perform private.fail(409, '검토하는 사이 신청 내용이 바뀌었습니다. 새 내용을 다시 확인해 주세요.');
  end if;

  select * into existing from private.members m where m.uid = private.same_quick(member);
  if existing.uid is not null then
    if member.approval = 'approved' then
      perform private.fail(409, '그 호수에 같은 닉네임의 회원이 이미 있습니다.');
    elsif existing.approval = 'suspended' then
      perform private.fail(409, '정지된 회원이 다시 낸 신청입니다. 정지를 먼저 해제해 주세요.');
    end if;
    -- 간편번호만 새 신청의 것으로 바꾼다. 그 전에 로그인한 기기는 모두 끊기고, 신청한 기기만 연결된다.
    update private.quick_accounts q set pin_hash = fresh.pin_hash, pin_version = q.pin_version + 1
    from private.quick_accounts fresh where q.uid = existing.uid and fresh.uid = target;
    update private.quick_devices d set uid = q.uid, pin_version = q.pin_version
    from private.quick_accounts q where d.uid = target and q.uid = existing.uid;
    update private.quick_accounts q set merged_into = existing.uid where q.uid = target;
    update private.members m set approval = 'rejected', unit_request = null, reason = '이미 있는 회원의 간편번호를 바꾼 신청' where m.uid = target;
    perform private.log_member(actor, '간편번호 다시 정하기 승인', existing);
  else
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
  end if;

  -- 막혀 있던 로그인도 푼다. 남이 일부러 틀려 막아 두어도 다시 신청하면 풀린다.
  delete from private.quick_tries t using private.quick_accounts q
  where q.uid = member.uid and t.target = private.quick_target((request ->> 'dong')::int, (request ->> 'ho')::int, q.nick_key);
  -- 같은 닉네임으로 여러 번 신청했다면 나머지는 닫는다. 남겨 두면 잘못 눌러 간편번호가 바뀐다.
  update private.members m set approval = 'rejected', reason = '같은 닉네임의 다른 신청이 승인되었습니다. 로그아웃한 뒤 간편번호로 로그인해 주세요.'
  from private.quick_accounts q, private.quick_accounts mine
  where mine.uid = member.uid and q.uid = m.uid and q.uid <> member.uid and q.nick_key = mine.nick_key and m.approval = 'pending'
    and m.unit_request ->> 'dong' = request ->> 'dong' and m.unit_request ->> 'ho' = request ->> 'ho';
end $$;

-- ── 화면이 부르는 함수 ────────────────────────────────

create function private.quick_target(dong int, ho int, nick_key text) returns text
language sql immutable set search_path = '' as $$ select format('%s-%s-%s', dong, ho, nick_key) $$;

/* 가입 신청. 이미 있는 회원과 같은 호수·닉네임이어도 똑같이 접수하고, 겹친다는 사실은 관리자에게만 보여준다.
   신청번호는 me()가 돌려준다. */
create function public.quick_request(dong int, ho int, nickname text, pin text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  device uuid := private.quick_device();
  client_ip text := private.client_ip();
  nick text := private.clean_nick(nickname);
  key text := private.nick_key(nick);
  request jsonb;
  hash text;
  new_code text;
begin
  if (pin ~ '^[0-9]{6}$') is not true then
    perform private.fail(400, '간편번호는 숫자 6자리입니다.');
  elsif private.is_weak_pin(pin, dong, ho) then
    perform private.fail(400, '남이 맞히기 쉬운 번호입니다. 다른 번호로 정해 주세요.');
  end if;
  request := private.parse_request(jsonb_build_object('dong', dong, 'ho', ho, 'planType', (
    select u.plan_type from private.units u where u.dong = quick_request.dong and u.ho = quick_request.ho)));
  hash := extensions.crypt(pin, extensions.gen_salt('bf', 10));

  perform pg_advisory_xact_lock(7461);
  if exists (select from private.members m where m.uid = device) or private.linked_uid(device) is not null then
    perform private.fail(409, '이 기기에서 이미 신청했습니다.');
  end if;
  delete from private.quick_tries t where t.at < now() - interval '1 day';
  if (select count(*) from private.quick_tries t where t.kind = 'apply' and t.ip = client_ip and t.at > now() - interval '1 hour') >= 30 then
    perform private.fail(429, '지금은 신청이 많습니다. 한 시간 뒤에 다시 시도해 주세요.');
  end if;
  insert into private.quick_tries (kind, target, ip) values ('apply', '', client_ip);

  -- 한 번 쓴 번호는 다시 쓰지 않는다. 네 자리가 거의 찼으면 여섯 자리로 넘어간다.
  for i in 1..60 loop
    new_code := case when i <= 30 then 1000 + floor(random() * 9000) else 100000 + floor(random() * 900000) end::int::text;
    exit when not exists (select from private.quick_accounts q where q.code = new_code);
  end loop;
  insert into private.members (uid, name, relation, unit_request) values (device, nick, '카페 닉네임', request);
  insert into private.quick_accounts (uid, code, nick_key, pin_hash) values (device, new_code, key, hash);
  insert into private.quick_devices (device_uid, uid, pin_version) values (device, device, 1);
end $$;

/* 다른 기기에서 로그인. ok, wrong, locked 중 하나를 돌려준다. 오류를 내면 틀린 횟수 기록까지 취소되므로 값으로 알린다.
   없는 회원, 승인 전, 틀린 번호는 답도 걸리는 시간도 같다.
   한 회원에 15분에 5번, 하루에 10번까지 틀릴 수 있다. 막혀도 이미 로그인한 기기는 그대로 쓴다. */
create function public.quick_login(dong int, ho int, nickname text, pin text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  device uuid := private.quick_device();
  client_ip text := private.client_ip();
  key text := private.nick_key(private.clean_nick(nickname));
  try_target text := private.quick_target(dong, ho, key);
  account private.quick_accounts;
  hash text;
begin
  if dong is null or ho is null or (pin ~ '^[0-9]{6}$') is not true then
    perform private.fail(400, '동·호수와 숫자 6자리 간편번호를 적어 주세요.');
  end if;
  -- 한꺼번에 여러 번 보내도 차례로 센다.
  perform pg_advisory_xact_lock(hashtextextended('quick target ' || try_target, 0));
  perform pg_advisory_xact_lock(hashtextextended('quick ip ' || client_ip, 0));
  delete from private.quick_tries t where t.at < now() - interval '1 day';
  if (select count(*) from private.quick_tries t where t.kind = 'login' and t.target = try_target and t.at > now() - interval '15 minutes') >= 5
    or (select count(*) from private.quick_tries t where t.kind = 'login' and t.target = try_target and t.at > now() - interval '1 day') >= 10
    or (select count(*) from private.quick_tries t where t.kind = 'login' and t.ip = client_ip and t.at > now() - interval '1 hour') >= 20 then
    return 'locked';
  end if;

  select q.* into account
  from private.quick_accounts q
  join private.members m on m.uid = q.uid and m.approval in ('approved', 'suspended')
  join private.units u on u.id = m.unit_id
  where q.nick_key = key and u.dong = quick_login.dong and u.ho = quick_login.ho;
  hash := coalesce(account.pin_hash, '$2a$10$abcdefghijklmnopqrstuuPVmMdfEEXCmQpUjhXjAGk0dF1MQx1Xi');
  if extensions.crypt(pin, hash) <> hash or account.uid is null then
    insert into private.quick_tries (kind, target, ip) values ('login', try_target, client_ip);
    return 'wrong';
  end if;
  insert into private.quick_devices as d (device_uid, uid, pin_version) values (device, account.uid, account.pin_version)
  on conflict (device_uid) do update set uid = excluded.uid, pin_version = excluded.pin_version;
  return 'ok';
end $$;

-- ── 누가 부를 수 있는지 ───────────────────────────────

revoke execute on all functions in schema private from public, anon, authenticated, service_role;

grant execute on function
  public.quick_request(int, int, text, text),
  public.quick_login(int, int, text, text)
to authenticated;
