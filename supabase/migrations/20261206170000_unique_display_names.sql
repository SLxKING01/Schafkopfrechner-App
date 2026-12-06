-- F6: display names are unique, ignoring case and surrounding spaces.
--
-- Existing duplicates keep the name on the finished (else oldest) profile;
-- the others get a number appended. A signup whose name is taken in the
-- meantime gets the next free number instead of failing, and renaming to a
-- taken name raises 23505 with a readable message.

create function private.sk_display_name_key(p_name text) returns text
language sql immutable set search_path='' as $$
  select lower(btrim(p_name));
$$;
revoke all on function private.sk_display_name_key(text) from public,anon,authenticated;

create function private.sk_free_display_name(p_name text, p_user_id uuid) returns text
language plpgsql stable set search_path='' as $$
declare base text:=btrim(p_name); candidate text:=btrim(p_name); n int:=1;
begin
  while exists(select 1 from private.sk_profiles
    where private.sk_display_name_key(display_name)=private.sk_display_name_key(candidate)
      and user_id is distinct from p_user_id) loop
    n:=n+1;
    candidate:=left(base,40-char_length(' '||n))||' '||n;
  end loop;
  return candidate;
end $$;
revoke all on function private.sk_free_display_name(text,uuid) from public,anon,authenticated;

-- Rename existing duplicates before the index exists.
do $$
declare r record;
begin
  for r in
    select p.user_id, p.display_name from (
      select p.user_id, p.display_name, row_number() over (
        partition by private.sk_display_name_key(p.display_name)
        order by p.setup_completed desc, u.created_at, p.user_id) as rank
      from private.sk_profiles p join auth.users u on u.id=p.user_id
    ) p where p.rank>1
  loop
    update private.sk_profiles
      set display_name=private.sk_free_display_name(r.display_name, r.user_id)
      where user_id=r.user_id;
  end loop;
end $$;

create unique index sk_profiles_display_name_unique
  on private.sk_profiles (private.sk_display_name_key(display_name));

create function private.sk_profiles_unique_name() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    new.display_name:=private.sk_free_display_name(new.display_name, new.user_id);
  elsif private.sk_display_name_key(new.display_name) is distinct from private.sk_display_name_key(old.display_name)
    and exists(select 1 from private.sk_profiles
      where private.sk_display_name_key(display_name)=private.sk_display_name_key(new.display_name)
        and user_id<>new.user_id) then
    raise exception 'Dieser Anzeigename ist schon vergeben. Bitte wähle einen anderen.'
      using errcode='23505';
  end if;
  return new;
end $$;
revoke all on function private.sk_profiles_unique_name() from public,anon,authenticated;

create trigger sk_profiles_unique_name
  before insert or update of display_name on private.sk_profiles
  for each row execute function private.sk_profiles_unique_name();

-- Lets registration tell the user up front that a name is taken. It answers
-- only yes or no; anonymous callers have no access to the private schema.
create function public.sk_display_name_available(p_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select char_length(btrim(coalesce(p_name,''))) between 2 and 40
    and not exists(select 1 from private.sk_profiles
      where private.sk_display_name_key(display_name)=private.sk_display_name_key(p_name)
        and user_id is distinct from auth.uid());
$$;
revoke all on function public.sk_display_name_available(text) from public;
grant execute on function public.sk_display_name_available(text) to anon,authenticated;
