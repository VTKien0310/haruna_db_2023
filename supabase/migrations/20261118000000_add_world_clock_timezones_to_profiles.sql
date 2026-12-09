alter table "public"."profiles"
  add column "world_clock_timezones" text[] not null default '{}';

alter table "public"."profiles"
  add constraint "profiles_world_clock_timezones_check"
  check (cardinality(world_clock_timezones) <= 6) not valid;

alter table "public"."profiles"
  validate constraint "profiles_world_clock_timezones_check";
