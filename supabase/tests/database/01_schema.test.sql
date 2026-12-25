-- Schema-wide rules: RLS everywhere, timestamptz everywhere, profile trigger.
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

select is_empty(
  $$
    select table_name || ' ' || grantee || ' ' || privilege_type
    from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'authenticated')
      and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')
  $$,
  'API roles have no TRUNCATE, TRIGGER or REFERENCES on public tables'
);

select is_empty(
  $$
    select table_name || ' ' || privilege_type
    from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'
      and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
  $$,
  'anon has read-only table privileges'
);

select is_empty(
  $$ select tablename from pg_tables where schemaname = 'public' and not rowsecurity $$,
  'RLS is enabled on every public table'
);

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and not exists (
        select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
      )
  $$,
  'Every public table has at least one policy'
);

select is_empty(
  $$
    select table_name || '.' || column_name
    from information_schema.columns
    where table_schema = 'public' and data_type = 'timestamp without time zone'
  $$,
  'No public column uses timestamp without time zone'
);

select has_function('public', 'is_admin', 'is_admin() exists');

insert into auth.users (id, email, raw_user_meta_data)
values ('44444444-4444-4444-8444-444444444444', 'trigger-test@example.com', '{"full_name": "Trigger Test"}');

select is(
  (select display_name from public.profiles where id = '44444444-4444-4444-8444-444444444444'),
  'Trigger Test',
  'Signing up creates a profile with the provider name'
);

select * from finish();
rollback;
