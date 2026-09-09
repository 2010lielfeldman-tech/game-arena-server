-- NexChat schema: servers/channels/DMs/messages, RLS, and the SECURITY
-- DEFINER helpers/RPCs used to avoid RLS recursion and to create DMs safely.
-- Applied to the live project at https://ooqdyxftazegqauwxvtg.supabase.co
-- via the Supabase MCP tools; this file documents it for reproducibility.

-- profiles ---------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  color text not null default '#5865F2',
  emoji text not null default '🙂',
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, color, emoji)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'color', '#5865F2'),
    coalesce(new.raw_user_meta_data->>'emoji', '🙂')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- servers ------------------------------------------------------------------
create table public.servers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  icon text not null default '💬',
  owner_id uuid not null references public.profiles(id),
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table public.server_members (
  server_id uuid not null references public.servers(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (server_id, user_id)
);

create or replace function public.is_server_member(p_server_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.server_members
    where server_id = p_server_id and user_id = auth.uid()
  );
$$;

-- channels (text/voice channels inside a server, or DMs when server_id is null) ---
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  server_id uuid references public.servers(id) on delete cascade,
  type text not null check (type in ('text','voice','dm')),
  name text,
  is_group boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.channel_members (
  channel_id uuid not null references public.channels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (channel_id, user_id)
);

create or replace function public.is_channel_member(p_channel_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.channel_members
    where channel_id = p_channel_id and user_id = auth.uid()
  );
$$;

create or replace function public.can_access_channel(p_channel_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.channels c
    where c.id = p_channel_id
      and (
        (c.server_id is not null and public.is_server_member(c.server_id))
        or public.is_channel_member(c.id)
      )
  );
$$;

-- messages -------------------------------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  sender_id uuid not null references public.profiles(id),
  text text not null default '',
  media jsonb,
  created_at timestamptz not null default now()
);
create index messages_channel_created_idx on public.messages (channel_id, created_at);
create index channel_members_user_id_idx on public.channel_members(user_id);
create index channels_server_id_idx on public.channels(server_id);
create index messages_sender_id_idx on public.messages(sender_id);
create index server_members_user_id_idx on public.server_members(user_id);
create index servers_owner_id_idx on public.servers(owner_id);

-- DM creation RPCs (SECURITY DEFINER so a caller can seed channel_members
-- rows for the OTHER participant too, while the plain insert policy only
-- lets people add themselves to a channel) ----------------------------------
create or replace function public.create_dm(other_username text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  other_id uuid;
  existing_channel uuid;
  new_channel uuid;
begin
  if me is null then raise exception 'NOT_AUTH'; end if;

  select id into other_id from public.profiles where username = lower(trim(other_username));
  if other_id is null or other_id = me then raise exception 'BAD_USER'; end if;

  select c.id into existing_channel
  from public.channels c
  where c.type = 'dm' and c.is_group = false
    and exists (select 1 from public.channel_members cm where cm.channel_id = c.id and cm.user_id = me)
    and exists (select 1 from public.channel_members cm where cm.channel_id = c.id and cm.user_id = other_id)
  limit 1;
  if existing_channel is not null then return existing_channel; end if;

  insert into public.channels (type, is_group) values ('dm', false) returning id into new_channel;
  insert into public.channel_members (channel_id, user_id) values (new_channel, me), (new_channel, other_id);
  return new_channel;
end;
$$;

create or replace function public.create_group_dm(other_usernames text[], group_name text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  member_ids uuid[];
  new_channel uuid;
begin
  if me is null then raise exception 'NOT_AUTH'; end if;

  select array_agg(distinct p.id) into member_ids
  from public.profiles p
  where p.username = any(select lower(trim(u)) from unnest(other_usernames) as u) and p.id <> me;

  member_ids := array(select distinct unnest(coalesce(member_ids, '{}') || me));
  if array_length(member_ids, 1) is null or array_length(member_ids, 1) < 3 then
    raise exception 'NEED_MORE_MEMBERS';
  end if;

  insert into public.channels (type, is_group, name) values ('dm', true, group_name) returning id into new_channel;
  insert into public.channel_members (channel_id, user_id) select new_channel, unnest(member_ids);
  return new_channel;
end;
$$;

-- RLS --------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.servers enable row level security;
alter table public.server_members enable row level security;
alter table public.channels enable row level security;
alter table public.channel_members enable row level security;
alter table public.messages enable row level security;

create policy "profiles are readable by any signed-in user" on public.profiles
  for select to authenticated using (true);
create policy "users manage their own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid()));

create policy "servers are readable by any signed-in user" on public.servers
  for select to authenticated using (true);
create policy "users create servers they own" on public.servers
  for insert to authenticated with check (owner_id = (select auth.uid()));

create policy "members can list their server's roster" on public.server_members
  for select to authenticated using (public.is_server_member(server_id));
create policy "users can join a server (insert their own membership)" on public.server_members
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "members can see their channels" on public.channels
  for select to authenticated using (
    (server_id is not null and public.is_server_member(server_id))
    or public.is_channel_member(id)
  );
create policy "server owners create channels" on public.channels
  for insert to authenticated with check (
    server_id is not null and exists (select 1 from public.servers s where s.id = server_id and s.owner_id = auth.uid())
    or (server_id is null and type = 'dm')
  );

create policy "members can see channel membership" on public.channel_members
  for select to authenticated using (public.is_channel_member(channel_id));
create policy "users can only add themselves to a channel" on public.channel_members
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "members read messages in their channels" on public.messages
  for select to authenticated using (public.can_access_channel(channel_id));
create policy "members send messages to their channels" on public.messages
  for insert to authenticated with check (sender_id = (select auth.uid()) and public.can_access_channel(channel_id));

-- Lock every SECURITY DEFINER helper down to `authenticated` only (never
-- `anon`/`public` — Supabase grants EXECUTE to those by default on new
-- functions via `alter default privileges`, which must be revoked explicitly).
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;

revoke execute on function public.is_server_member(uuid) from public, anon;
revoke execute on function public.is_channel_member(uuid) from public, anon;
revoke execute on function public.can_access_channel(uuid) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.create_dm(text) from public, anon;
revoke execute on function public.create_group_dm(text[], text) from public, anon;

grant execute on function public.is_server_member(uuid) to authenticated;
grant execute on function public.is_channel_member(uuid) to authenticated;
grant execute on function public.can_access_channel(uuid) to authenticated;
grant execute on function public.create_dm(text) to authenticated;
grant execute on function public.create_group_dm(text[], text) to authenticated;

-- realtime -----------------------------------------------------------------
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.server_members;
alter publication supabase_realtime add table public.channels;
