export interface Profile {
  id: string;
  name: string | null;
  user_id: string | null;
  birth_date: string;
  work_start_date: string;
  world_clock_timezones: string[];
  created_at: string;
  updated_at: string;
}

export const WORLD_CLOCK_MAX_TIMEZONES = 6;

export enum UserSpecialPermissionType {
  MANAGE_WORKDAY_EXCEPTIONS = 0,
}

export interface UserSpecialPermission {
  id: number;
  user_id: string;
  created_at: string;
  permission: UserSpecialPermissionType;
}
