-- 요청받은 회원의 자료를 실제로 지운다. 최고 관리자만 하고, 되돌릴 수 없다.
--
-- 이 파일을 적용하는 것만으로는 아무것도 지워지지 않는다. 평소의 글 삭제는 그대로 표시만 남긴다.
-- 같은 집에 다른 회원이 있으면 그 집 글과 사진을 함께 지울지, 글쓴이만 지울지 최고 관리자가 고른다.
-- R2 파일은 DB가 지울 수 없어 erased_photos에 이름을 적어 두고, Worker가 지운 뒤에 줄을 없앤다.

-- 글쓴이만 지운 글과 사진은 주인이 비어 있다.
alter table private.defects alter column author_uid drop not null;
alter table private.photos alter column owner_uid drop not null;
alter table private.defects drop constraint defects_check5;
alter table private.defects add constraint defects_deleted_by_check check (deleted_by is null or deleted_at is not null);

-- DB에서는 지웠고 R2에서는 아직 지우지 않은 파일
create table private.erased_photos (
  id uuid primary key,
  at timestamptz not null default now()
);
alter table private.erased_photos enable row level security;

-- ── 삭제를 막는 장치에 완전 삭제만 예외로 둔다 ─────────

/* 지금 완전 삭제하는 사람들. admin_erase_member 안에서만 값이 있고, 밖에서는 정할 길이 없다. */
create function private.erasing() returns uuid[]
language sql stable set search_path = '' as $$
  select string_to_array(nullif(current_setting('apt.erasing', true), ''), ',')::uuid[]
$$;

create function private.can_erase(owner uuid) returns boolean
language sql stable set search_path = '' as $$
  select private.erasing() is not null and (owner is null or owner = any (private.erasing()))
$$;

create or replace function private.guard_defect() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if private.can_erase(old.author_uid) then
      return old;
    end if;
    raise exception '하자 글은 지우지 않고 deleted_at만 채웁니다.';
  end if;
  if (new.id, new.scope, new.no, new.unit_id, new.plan_type, new.created_on)
      is distinct from (old.id, old.scope, old.no, old.unit_id, old.plan_type, old.created_on)
    or (new.author_uid is distinct from old.author_uid and not (new.author_uid is null and private.can_erase(old.author_uid))) then
    raise exception '하자 글의 주인, 번호, 등록일은 바꿀 수 없습니다.';
  end if;
  return new;
end $$;

create or replace function private.guard_photo() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- 지우는 글에는 가족이 붙인 사진도 있다.
    if private.can_erase(old.owner_uid) or exists (select from private.defects d where d.id = old.defect_id and private.can_erase(d.author_uid)) then
      return old;
    end if;
    raise exception '사진은 지우지 않습니다.';
  end if;
  if (new.id, new.bytes, new.created_at) is distinct from (old.id, old.bytes, old.created_at)
    or (new.owner_uid is distinct from old.owner_uid and not (new.owner_uid is null and private.can_erase(old.owner_uid)))
    or (old.defect_id is not null and new.defect_id is distinct from old.defect_id) then
    raise exception '사진의 주인, 크기, 붙은 글은 바꿀 수 없습니다.';
  end if;
  return new;
end $$;

/* 빠른 가입 파일의 것에, 완전 삭제하는 동안은 이전 값을 남기지 않는 조건을 더했다. 남기면 지운 사람이 기록에 다시 적힌다. */
create or replace function private.record_defect_change() returns trigger
language plpgsql set search_path = '' as $$
declare
  before jsonb;
begin
  if private.erasing() is not null then
    return null;
  end if;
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

/* 사진 파일의 것에서 isMine만 바꿨다. 글쓴이가 지워진 글은 누구의 것도 아니다. */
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
    'isMine', (d.author_uid = actor.uid) is true,
    'canEdit', private.can_edit(actor, d),
    'canSetStatus', private.can_set_status(actor, d),
    'canDelete', d.deleted_at is null and private.owns_for_delete(actor, d),
    'households', case when d.scope = 'type' then 1 + cardinality(d.same_unit_ids) else 0 end,
    'isMarkedSame', coalesce(actor.unit_id = any (d.same_unit_ids), false),
    'canMarkSame', private.can_mark_same(actor, my_type, d))
$$;

-- ── 무엇을 지울지 ─────────────────────────────────────

/* 완전 삭제할 수 있는 회원인지. 아직 쓰고 있는 사람과 관리자는 먼저 권한을 거두게 해서, 한 번 잘못 눌러 지워지는 일을 막는다. */
create function private.erase_target(target uuid) returns private.members
language plpgsql set search_path = '' as $$
declare
  member private.members := private.find_member(target);
begin
  if exists (select from private.quick_accounts q where q.uid = target and q.merged_into is not null) then
    perform private.fail(404, '없는 회원입니다.');
  elsif member.role <> 'resident' then
    perform private.fail(409, '관리자는 완전히 지울 수 없습니다. 먼저 일반 권한으로 바꿔 주세요.');
  elsif member.approval = 'approved' then
    perform private.fail(409, '승인된 회원은 완전히 지울 수 없습니다. 먼저 일시 정지하거나 이사 처리해 주세요.');
  end if;
  return member;
end $$;

/* uids: 이 회원과, 간편번호를 다시 정하려고 낸 이 회원의 다른 신청
   posts, photos: 언제나 지울 것
   shared_posts, shared_photos: 다른 사람도 쓰고 있어 지울지 물어볼 것. 그 집에 다른 회원이 있는 글과, 남의 글에 붙인 사진이다. */
create function private.erase_plan(target uuid, out uids uuid[], out posts uuid[], out shared_posts uuid[], out photos uuid[], out shared_photos uuid[], out shared_with jsonb)
language plpgsql set search_path = '' as $$
begin
  uids := array(
    with recursive same (uid) as (
      select target
      union
      select q.uid from private.quick_accounts q join same s on q.merged_into = s.uid)
    select s.uid from same s);
  shared_posts := array(
    select d.id from private.defects d
    where d.author_uid = any (uids) and d.scope = 'unit'
      and exists (select from private.members m where m.unit_id = d.unit_id and m.uid <> all (uids)));
  posts := array(
    select d.id from private.defects d
    where (d.author_uid = any (uids) and d.id <> all (shared_posts))
      -- 먼저 지운 가족이 남긴 글. 그 집에 마지막으로 남은 회원과 함께 지운다.
      or (d.author_uid is null and d.scope = 'unit' and d.unit_id in (select m.unit_id from private.members m where m.uid = any (uids))
        and not exists (select from private.members m where m.unit_id = d.unit_id and m.uid <> all (uids))));
  photos := array(
    select p.id from private.photos p left join private.defects d on d.id = p.defect_id
    where p.defect_id = any (posts)
      -- 붙이지 않았거나 글에서 뺀 사진은 아무도 보지 못하므로 묻지 않고 지운다.
      or (p.owner_uid = any (uids) and (d.id is null or not d.photos @> jsonb_build_array(jsonb_build_object('id', p.id)))));
  shared_photos := array(
    select p.id from private.photos p
    where (p.owner_uid = any (uids) or p.defect_id = any (shared_posts)) and p.id <> all (photos));
  shared_with := (
    select coalesce(jsonb_agg(format('%s (%s)', m.name, m.relation) order by m.requested_on, m.uid), '[]')
    from private.members m
    where m.uid <> all (uids) and m.unit_id in (
      select d.unit_id from private.defects d
      where d.scope = 'unit' and (d.id = any (shared_posts) or d.id in (select p.defect_id from private.photos p where p.id = any (shared_photos)))));
end $$;

create function private.erase_json(target uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'posts', cardinality(p.posts), 'photos', cardinality(p.photos),
    'sharedPosts', cardinality(p.shared_posts), 'sharedPhotos', cardinality(p.shared_photos), 'sharedWith', p.shared_with)
  from private.erase_plan(target) p
$$;

-- ── 화면이 부르는 함수 ────────────────────────────────

/* 지우기 전에 몇 건이 지워지는지 보여준다. */
create function public.admin_erase_preview(target uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  member private.members;
begin
  perform private.require_level('superAdmin');
  member := private.erase_target(target);
  return private.erase_json(member.uid);
end $$;

/* typed_name은 최고 관리자가 손으로 적은 이름, seen은 화면에서 본 건수다. 다르면 지우지 않는다.
   keep_shared가 참이면 함께 쓰는 글과 사진은 남기고 누가 올렸는지만 지운다.
   하나라도 실패하면 모두 되돌아간다. 지운 글이 그 집이나 공용부의 마지막 번호였다면 다음 글이 같은 번호를 쓸 수 있다. */
create function public.admin_erase_member(target uuid, typed_name text, seen jsonb, keep_shared boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor private.members := private.begin_change('superAdmin');
  member private.members := private.erase_target(target);
  plan record;
  gone_posts uuid[];
  gone_photos uuid[];
  accounts uuid[];
  empty_units uuid[];
begin
  if regexp_replace(coalesce(typed_name, ''), '\s', '', 'g') <> regexp_replace(member.name, '\s', '', 'g') then
    perform private.fail(400, '적은 이름이 회원의 이름과 다릅니다.');
  end if;

  -- 이 사람이 하던 쓰기가 끝나기를 기다리고, 가족이 같은 글을 고치지 못하게 잠근 뒤에 센다.
  select p.uids into plan from private.erase_plan(target) p;
  perform pg_advisory_xact_lock(hashtextextended('writer ' || u, 0)) from unnest(plan.uids) u;
  perform from private.defects d
  where d.author_uid = any (plan.uids) or d.author_uid is null or d.id in (select p.defect_id from private.photos p where p.owner_uid = any (plan.uids))
  order by d.id for update;
  if private.erase_json(target) is distinct from seen then
    perform private.fail(409, '확인하는 사이 글이나 사진이 바뀌었습니다. 다시 확인해 주세요.');
  end if;
  select * into plan from private.erase_plan(target);
  if cardinality(plan.shared_posts || plan.shared_photos) > 0 and keep_shared is null then
    perform private.fail(400, '함께 쓰는 글과 사진을 지울지 골라 주세요.');
  end if;
  gone_posts := plan.posts || case when keep_shared is true then '{}' else plan.shared_posts end;
  gone_photos := plan.photos || case when keep_shared is true then '{}' else plan.shared_photos end;
  accounts := plan.uids || array(
    select d.device_uid from private.quick_devices d
    where d.uid = any (plan.uids) and not exists (select from private.members m where m.uid = d.device_uid));
  empty_units := array(
    select m.unit_id from private.members m
    where m.uid = any (plan.uids) and not exists (select from private.members o where o.unit_id = m.unit_id and o.uid <> all (plan.uids)));

  perform set_config('apt.erasing', array_to_string(plan.uids, ','), true);

  -- 사진. 남는 글에서는 지운 사진만 뺀다.
  insert into private.erased_photos (id) select unnest(gone_photos);
  update private.defects d set photos = (
    select coalesce(jsonb_agg(x.item order by x.at), '[]')
    from jsonb_array_elements(d.photos) with ordinality x (item, at) where (x.item ->> 'id')::uuid <> all (gone_photos))
  where d.id <> all (gone_posts) and d.id in (select p.defect_id from private.photos p where p.id = any (gone_photos));
  delete from private.photos p where p.id = any (gone_photos);
  update private.photos p set owner_uid = null where p.owner_uid = any (plan.uids);

  -- 글과 바뀐 기록
  delete from private.defect_changes c where c.defect_id = any (gone_posts);
  update private.defect_changes c set actor_uid = null where c.actor_uid = any (plan.uids);
  update private.defect_changes c set old = c.old - 'deleted_by' where (c.old ->> 'deleted_by')::uuid = any (plan.uids);
  delete from private.defects d where d.id = any (gone_posts);
  update private.defects d set
    author_uid = case when d.author_uid = any (plan.uids) then null else d.author_uid end,
    deleted_by = case when d.deleted_by = any (plan.uids) then null else d.deleted_by end
  where d.author_uid = any (plan.uids) or d.deleted_by = any (plan.uids);
  -- '우리 집도 있어요'는 집의 표시라, 그 집에 남은 회원이 없을 때만 지운다.
  update private.defects d set same_unit_ids = array(select u from unnest(d.same_unit_ids) u where u <> all (empty_units))
  where d.same_unit_ids && empty_units;

  -- 관리자 처리 기록. 무슨 일이 있었는지는 남기고 누구인지만 지운다.
  update private.logs l set target = '삭제된 회원', target_uid = null, reason = '' where l.target_uid = any (plan.uids);
  update private.logs l set
    actor = '삭제된 회원', actor_uid = null,
    -- 자기 글에 한 일에는 집의 동·호수가 적혀 있다.
    target = case when l.action in ('글 삭제', '글 되살리기') then '삭제된 회원의 글' else l.target end
  where l.actor_uid = any (plan.uids);

  -- 빠른 가입과 회원
  delete from private.quick_tries t using private.quick_accounts q
  where q.uid = any (plan.uids) and right(t.target, length(q.nick_key) + 1) = '-' || q.nick_key;
  delete from private.quick_devices d where d.uid = any (plan.uids);
  delete from private.quick_accounts q where q.uid = any (plan.uids);
  delete from private.members m where m.uid = any (plan.uids);

  -- 로그인 계정. 이메일, 비밀번호, 로그인 상태는 users를 지울 때 함께 지워진다. 로그인 기록에는 이메일이 따로 적혀 있다.
  delete from auth.audit_log_entries a
  where a.payload ->> 'actor_id' = any (accounts::text[]) or a.payload #>> '{traits,user_id}' = any (accounts::text[]);
  delete from auth.flow_state f where f.user_id = any (accounts);
  delete from auth.users u where u.id = any (accounts);

  perform set_config('apt.erasing', '', true);
  -- 요청을 처리했다는 사실만 남긴다. 누구였는지는 적지 않는다.
  perform private.write_log(actor, '회원 완전 삭제', '삭제된 회원', null, format('글 %s건, 사진 %s장', cardinality(gone_posts), cardinality(gone_photos)));
end $$;

/* 아직 R2에 남아 있는 파일 */
create function public.admin_erased_photos() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_level('superAdmin');
  return (select coalesce(jsonb_agg(e.id order by e.at, e.id), '[]') from private.erased_photos e);
end $$;

/* Worker가 R2에서 지운 뒤에 부른다. 직접 부르면 파일만 남으므로 화면에서는 쓰지 않는다. */
create function public.admin_forget_erased_photos(ids text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_level('superAdmin');
  delete from private.erased_photos e where e.id::text = any (ids);
end $$;

-- ── 누가 부를 수 있는지 ───────────────────────────────

revoke execute on all functions in schema private from public, anon, authenticated, service_role;

grant execute on function
  public.admin_erase_preview(uuid),
  public.admin_erase_member(uuid, text, jsonb, boolean),
  public.admin_erased_photos(),
  public.admin_forget_erased_photos(text[])
to authenticated;
