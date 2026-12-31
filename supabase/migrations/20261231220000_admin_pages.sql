-- 관리자 목록을 한 쪽씩 내려보낸다. 거르기와 검색도 여기서 해서, 화면은 보이는 줄만 받는다.
--
-- 표와 자료는 바꾸지 않고 함수만 더한다.
-- admin_members, admin_units, admin_logs는 아직 배포하지 않은 이전 화면이 부르므로 남겨 둔다.
-- admin_defects와 admin_common은 한꺼번에 인쇄하는 리포트가 계속 쓴다.

/* 한 쪽의 줄 수. src/domain/page.ts의 PAGE_SIZE와 같아야 하고, 부르는 쪽이 늘릴 수 없다. */
create function private.page_size() returns int
language sql immutable set search_path = '' as $$ select 20 $$;

/* 없는 쪽을 물으면 가장 가까운 쪽을 준다. 마지막 쪽의 신청을 모두 처리해도 빈 화면이 나오지 않는다. */
create function private.page_at(page int, total bigint) returns int
language sql immutable set search_path = '' as $$
  select least(greatest(coalesce(page, 1), 1), greatest(ceil(total::numeric / private.page_size()), 1))::int
$$;

/* 검색어를 띄어쓰기로 나눈다. 비어 있으면 빈 목록이라 모두 통과한다. */
create function private.search_words(raw text) returns text[]
language plpgsql set search_path = '' as $$
begin
  if length(raw) > 100 then
    perform private.fail(400, '검색어는 100자까지 쓸 수 있습니다.');
  end if;
  return array_remove(regexp_split_to_array(lower(coalesce(raw, '')), '\s+'), '');
end $$;

/* 낱말이 모두 들어 있는지. 검색어의 %나 _도 글자 그대로 찾는다. */
create function private.has_words(content text, words text[]) returns boolean
language sql immutable set search_path = '' as $$
  select not exists (select from unnest(words) w where position(w in lower(content)) = 0)
$$;

-- ── 하자 ──────────────────────────────────────────────

/* trade가 빈 문자열이면 공종을 모르는 것만, null이면 모두. */
create function public.admin_defect_page(status text, dong int, trade text, words text, page int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('superAdmin');
  my_type text := private.my_type(actor);
  asked text[] := private.search_words(words);
begin
  return (
    with found as materialized (
      select d.id, d.created_on, d.no
      from private.defects d join private.units u on u.id = d.unit_id
      where d.scope = 'unit' and private.can_read(actor, my_type, d)
        and (admin_defect_page.status is null or d.status = admin_defect_page.status)
        and (admin_defect_page.dong is null or u.dong = admin_defect_page.dong)
        and (admin_defect_page.trade is null or d.trade = admin_defect_page.trade)
        and private.has_words(format('%s동 %s호 %s %s %s %s', u.dong, u.ho, d.space, d.part, d.symptom, d.note), asked)),
    here as (select count(*) as total, private.page_at(admin_defect_page.page, count(*)) as page from found),
    -- 번호는 집마다 1번부터라 같은 날 같은 번호가 여럿이다. id까지 봐야 쪽을 넘길 때 겹치거나 빠지지 않는다.
    shown as (
      select f.* from found f order by f.created_on desc, f.no desc, f.id
      limit private.page_size() offset (select (h.page - 1) * private.page_size() from here h))
    select jsonb_build_object('total', h.total, 'page', h.page, 'rows', (
      select coalesce(jsonb_agg(private.defect_json(actor, my_type, d) order by d.created_on desc, d.no desc, d.id), '[]')
      from shown s join private.defects d on d.id = s.id))
    from here h);
end $$;

/* 시설 글과 타입 글. 승인 대기는 오래 기다린 글부터, 나머지는 최근 글부터 준다.
   status를 고르면 공개된 시설 글만 나온다. 타입 글에는 처리 상태가 없다. */
create function public.admin_common_page(is_waiting boolean, status text, scope text, words text, page int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('admin');
  my_type text := private.my_type(actor);
  asked text[] := private.search_words(words);
begin
  return (
    with posts as (select * from private.defects d where d.scope <> 'unit' and private.can_read(actor, my_type, d)),
    found as materialized (
      select p.id, p.created_on, p.no
      from posts p
      where (is_waiting is not true or p.review = 'pending')
        and (admin_common_page.status is null or (p.scope = 'common' and p.review = 'approved' and p.status = admin_common_page.status))
        and (admin_common_page.scope is null or p.scope = admin_common_page.scope)
        and private.has_words(format('%s %s %s %s %s', p.space, p.part, p.symptom, p.place_detail, p.note), asked)),
    here as (select count(*) as total, private.page_at(admin_common_page.page, count(*)) as page from found),
    ranked as (
      select f.id, row_number() over (order by
        case when is_waiting then f.created_on end, case when is_waiting then f.no end, f.created_on desc, f.no desc, f.id) as place
      from found f),
    shown as (
      select r.* from ranked r order by r.place
      limit private.page_size() offset (select (h.page - 1) * private.page_size() from here h))
    select jsonb_build_object(
      'total', h.total, 'page', h.page,
      'waiting', (select count(*) from posts p where p.review = 'pending'),
      'all', (select count(*) from posts),
      'rows', (
        select coalesce(jsonb_agg(private.defect_json(actor, my_type, d) order by s.place), '[]')
        from shown s join private.defects d on d.id = s.id))
    from here h);
end $$;

-- ── 회원 ──────────────────────────────────────────────

/* 관리자에게 보여줄 회원 한 줄. admin_members에 있던 것을 옮겼다. */
create function private.member_row(actor private.members, m private.members) returns jsonb
language sql stable set search_path = '' as $$
  select private.member_json(m) || jsonb_build_object(
    'requestedUnit', private.unit_json(asked),
    'sameUnitNames', (
      select coalesce(jsonb_agg(format('%s (%s)', o.name, o.relation) order by o.requested_on, o.uid), '[]')
      from private.members o
      where o.uid <> m.uid and o.approval = 'approved' and o.unit_id = case when m.unit_request is null then m.unit_id else asked.id end),
    'resetsPin', m.approval = 'pending' and private.same_quick(m) is not null,
    'canDecide', actor.uid <> m.uid,
    'canManage', private.can_manage(actor, m))
  from (select 1) one
  left join private.units asked on asked.dong = (m.unit_request ->> 'dong')::int and asked.ho = (m.unit_request ->> 'ho')::int
$$;

create or replace function public.admin_members() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('admin');
begin
  return (
    select coalesce(jsonb_agg(private.member_row(actor, m) order by m.requested_on, m.uid), '[]')
    from private.members m where private.is_confirmed(m.uid));
end $$;

/* state는 역할이나 승인 상태 하나. 오래 기다린 신청부터 준다. */
create function public.admin_member_page(is_waiting boolean, state text, words text, page int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.require_level('admin');
  asked text[] := private.search_words(words);
begin
  return (
    with people as materialized (
      select m.uid, m.name, m.role, m.approval, m.unit_id, m.requested_on, m.unit_request is not null and m.approval in ('pending', 'approved') as waits
      from private.members m where private.is_confirmed(m.uid)),
    found as materialized (
      select p.uid, p.requested_on
      from people p
      left join private.units u on u.id = p.unit_id
      left join private.quick_accounts q on q.uid = p.uid
      left join auth.users a on a.id = p.uid
      where (is_waiting is not true or p.waits)
        and (state is null or state in (p.role, p.approval))
        and private.has_words(concat_ws(' ', p.name, case when q.code is not null then '빠른 가입 신청번호 ' || q.code else a.email end, case when u.id is not null then format('%s동 %s호', u.dong, u.ho) end), asked)),
    here as (select count(*) as total, private.page_at(admin_member_page.page, count(*)) as page from found),
    shown as (
      select f.* from found f order by f.requested_on, f.uid
      limit private.page_size() offset (select (h.page - 1) * private.page_size() from here h))
    select jsonb_build_object(
      'total', h.total, 'page', h.page,
      'waiting', (select count(*) from people p where p.waits),
      'all', (select count(*) from people),
      'rows', (
        select coalesce(jsonb_agg(private.member_row(actor, m) order by m.requested_on, m.uid), '[]')
        from shown s join private.members m on m.uid = s.uid))
    from here h);
end $$;

-- ── 호수와 기록 ───────────────────────────────────────

/* 단지에 있는 동 번호. 고르는 칸에 쓴다. */
create function public.admin_dongs() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_level('admin');
  return (select coalesce(jsonb_agg(d.dong order by d.dong), '[]') from (select distinct u.dong from private.units u) d);
end $$;

/* people은 그 호수에 승인된 사람의 이름이다. 전에는 화면이 회원 전체를 받아 직접 맞췄다. */
create function public.admin_unit_page(dong int, ho text, is_unchecked_only boolean, page int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  asked text[];
begin
  perform private.require_level('admin');
  asked := private.search_words(ho);
  return (
    with found as materialized (
      select u.id, u.dong, u.ho
      from private.units u
      where (admin_unit_page.dong is null or u.dong = admin_unit_page.dong)
        and (is_unchecked_only is not true or not u.orientation_checked)
        and private.has_words(u.ho::text, asked)),
    here as (select count(*) as total, private.page_at(admin_unit_page.page, count(*)) as page from found),
    shown as (
      select f.* from found f order by f.dong, f.ho
      limit private.page_size() offset (select (h.page - 1) * private.page_size() from here h))
    select jsonb_build_object('total', h.total, 'page', h.page, 'rows', (
      select coalesce(jsonb_agg(private.unit_json(u) || jsonb_build_object('people', (
        select coalesce(jsonb_agg(format('%s (%s)', m.name, m.relation) order by m.requested_on, m.uid), '[]')
        from private.members m where m.unit_id = u.id and m.approval = 'approved' and private.is_confirmed(m.uid))) order by u.dong, u.ho), '[]')
      from shown s join private.units u on u.id = s.id))
    from here h);
end $$;

/* target을 주면 그 회원에게 한 일만. actions는 고르는 칸에 쓸 '한 일'의 종류다. */
create function public.admin_log_page(action text, words text, target uuid, page int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  asked text[];
begin
  perform private.require_level('superAdmin');
  asked := private.search_words(words);
  return (
    with found as materialized (
      select l.id
      from private.logs l
      where (admin_log_page.action is null or l.action = admin_log_page.action)
        and (admin_log_page.target is null or l.target_uid = admin_log_page.target)
        and private.has_words(format('%s %s %s', l.actor, l.target, l.reason), asked)),
    here as (select count(*) as total, private.page_at(admin_log_page.page, count(*)) as page from found),
    shown as (
      select f.id from found f order by f.id desc
      limit private.page_size() offset (select (h.page - 1) * private.page_size() from here h))
    select jsonb_build_object(
      'total', h.total, 'page', h.page,
      'actions', (select coalesce(jsonb_agg(a.action order by a.action), '[]') from (select distinct l.action from private.logs l) a),
      'rows', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', l.id::text, 'at', to_char(l.at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'), 'actor', l.actor,
          'action', l.action, 'target', l.target, 'targetUid', l.target_uid, 'reason', l.reason) order by l.id desc), '[]')
        from shown s join private.logs l on l.id = s.id))
    from here h);
end $$;

-- ── 누가 부를 수 있는지 ───────────────────────────────

revoke execute on all functions in schema private from public, anon, authenticated, service_role;

grant execute on function
  public.admin_defect_page(text, int, text, text, int),
  public.admin_common_page(boolean, text, text, text, int),
  public.admin_member_page(boolean, text, text, int),
  public.admin_dongs(),
  public.admin_unit_page(int, text, boolean, int),
  public.admin_log_page(text, text, uuid, int)
to authenticated;
