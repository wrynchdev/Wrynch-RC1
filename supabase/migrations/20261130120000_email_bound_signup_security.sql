-- Security hardening: bind bearer invitations and pilot signup links to verified account emails.
-- This migration is additive and intentionally does not alter existing memberships or customer records.

create or replace function public.accept_invite(p_token text, p_display_name text) returns uuid
  language plpgsql security definer set search_path = pg_catalog, public as
$$
declare
  inv public.shop_invite;
  v_email text;
  v_email_confirmed_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  select u.email, u.email_confirmed_at
    into v_email, v_email_confirmed_at
    from auth.users u
   where u.id = auth.uid();

  if v_email is null or v_email_confirmed_at is null then
    raise exception 'Verify your email address before accepting an invite' using errcode = '42501';
  end if;

  select * into inv
    from public.shop_invite
   where token = p_token
   for update;

  if not found or inv.accepted_at is not null then
    raise exception 'This invite link is no longer valid' using errcode = 'P0002';
  end if;

  if inv.created_at < now() - interval '14 days' then
    raise exception 'This invite has expired; ask for a new one' using errcode = 'P0002';
  end if;

  if lower(trim(v_email)) is distinct from lower(trim(inv.email)) then
    raise exception 'This invite was sent to a different email address' using errcode = '42501';
  end if;

  insert into public.shop_member (shop_id, user_id, role, display_name)
  values (inv.shop_id, auth.uid(), inv.role, trim(p_display_name))
  on conflict (shop_id, user_id) do update set role = excluded.role;

  update public.shop_invite
     set accepted_by = auth.uid(), accepted_at = now()
   where id = inv.id;

  return inv.shop_id;
end
$$;

create or replace function public.create_shop(
  p_name text,
  p_display_name text,
  p_template jsonb,
  p_pilot_token text default null
) returns uuid
  language plpgsql security definer set search_path = pg_catalog, public as
$$
declare
  v_shop uuid;
  v_req public.pilot_request;
  v_email text;
  v_email_confirmed_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  -- Preserve the existing owner workflow for adding another shop/location.
  if not exists (
    select 1 from public.shop_member
     where user_id = auth.uid() and role = 'owner'
  ) then
    select u.email, u.email_confirmed_at
      into v_email, v_email_confirmed_at
      from auth.users u
     where u.id = auth.uid();

    if v_email is null or v_email_confirmed_at is null then
      raise exception 'Verify your email address before creating a shop' using errcode = '42501';
    end if;

    select * into v_req
      from public.pilot_request
     where token = p_pilot_token
       and status = 'approved'
       and approved_at > now() - interval '30 days'
     for update;

    if not found then
      raise exception 'Wrynch is in a pilot program. Apply on the website and use the sign-up link we send you.' using errcode = '42501';
    end if;

    if lower(trim(v_email)) is distinct from lower(trim(v_req.email)) then
      raise exception 'This pilot link was issued to a different email address' using errcode = '42501';
    end if;

    update public.pilot_request
       set status = 'used', used_by = auth.uid(), used_at = now()
     where id = v_req.id;
  end if;

  perform public.validate_template(p_template);

  insert into public.shop (name)
  values (trim(p_name))
  returning id into v_shop;

  insert into public.shop_member (shop_id, user_id, role, display_name)
  values (v_shop, auth.uid(), 'owner', trim(p_display_name));

  insert into public.template (shop_id, name, version, data, created_by)
  values (v_shop, coalesce(p_template ->> 'name', 'Shop MPI'), 1, p_template, auth.uid());

  insert into public.rules_version (shop_id, number, created_by)
  values (v_shop, 1, auth.uid());

  return v_shop;
end
$$;

-- These SECURITY DEFINER helpers are only needed by other privileged database functions.
-- Their callers run as the function owner, so removing direct API-role execution preserves
-- the internal call chain while preventing arbitrary cross-shop metadata probes.
revoke all on function public.training_eligible(uuid),
  public.default_template(uuid),
  public.template_for(uuid, uuid),
  public.template_check_off(uuid, text),
  public.usable_check_in(uuid, integer, text)
  from public, anon, authenticated;
grant execute on function public.training_eligible(uuid),
  public.default_template(uuid),
  public.template_for(uuid, uuid),
  public.template_check_off(uuid, text),
  public.usable_check_in(uuid, integer, text)
  to service_role;

-- These formatters operate on supplied composite values. They do not need elevated privileges.
alter function public.followup_doc(public.declined_followup) security invoker;
alter function public.pilot_request_doc(public.pilot_request) security invoker;

-- Remove mutable-search-path warnings from the two non-definer functions.
alter function public.cmp(numeric, text, numeric) set search_path = pg_catalog, public;
alter function public.note_needs_approval() set search_path = pg_catalog, public;
