-- 계정과 사진 용량의 안전장치. 표와 이미 있는 회원, 글, 사진은 바꾸지 않는다.

/* 화면을 거치지 않고 로그인 서버에 직접 가입해도 지켜야 하는 것을 DB에서 정한다.
   1. 이메일을 인증하기 전에 적은 비밀번호는 인증하는 순간 버린다. 누가 적었는지 알 수 없기 때문이다.
      메일을 받은 사람이 비밀번호를 정할 때까지 needsPassword가 참으로 남는다.
   2. 가입 정보(user_metadata)의 크기를 제한한다. 승인 전에도 쓸 수 있는 칸이라 무료 DB를 채울 수 있다. */
create function private.guard_account() returns trigger
language plpgsql set search_path = '' as $$
declare
  has_password boolean;
begin
  if length(new.raw_user_meta_data::text) > 4000
    and (tg_op = 'INSERT' or new.raw_user_meta_data is distinct from old.raw_user_meta_data) then
    raise exception '가입 정보가 너무 큽니다.';
  end if;
  if tg_op = 'UPDATE' and new.email_confirmed_at is not null then
    if old.email_confirmed_at is null then
      new.encrypted_password := '';
    end if;
    -- 로그인 서버가 가입 정보를 통째로 다시 쓰기도 하므로, 비밀번호가 없는 동안은 바뀔 때마다 다시 적는다.
    has_password := coalesce(new.encrypted_password, '') <> '';
    if not has_password or new.encrypted_password is distinct from old.encrypted_password then
      new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}') || jsonb_build_object('needsPassword', not has_password);
    end if;
  end if;
  return new;
end $$;
revoke execute on function private.guard_account() from public, anon, authenticated, service_role;

create trigger guard_account before insert or update on auth.users
for each row execute function private.guard_account();

/* 사진 파일의 것에서 한 사람의 전체 용량 한도만 더했다. 사진은 지우지 않으므로, 한도가 없으면 한 계정이 모두의 공간을 다 쓸 수 있다. */
create or replace function public.begin_photo(bytes int, is_waiting boolean) returns uuid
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
  if (select coalesce(sum(p.bytes), 0) from private.photos p where p.owner_uid = actor.uid) + begin_photo.bytes > 500000000 then
    perform private.fail(409, '한 사람이 올릴 수 있는 사진 용량을 다 썼습니다. 글은 사진 없이 등록할 수 있습니다. 관리자에게 알려 주세요.');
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
