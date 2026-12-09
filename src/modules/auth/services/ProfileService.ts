import { useAuthStore } from "@/modules/auth/stores/AuthStore";
import type { User } from "@supabase/supabase-js";
import type { BackendPort } from "@/ports/backend/BackendPort";
import type { ProfileDetail } from "@/modules/auth/AuthTypes";
import { t } from "@/modules/auth/locales";
import type { ToastService } from "@/modules/master/services/ToastService";
import { WORLD_CLOCK_MAX_TIMEZONES } from "@/modules/auth/AuthEntities";

export class ProfileService {
  private readonly authStore = useAuthStore();

  constructor(
    private readonly backendPort: BackendPort,
    private readonly toastService: ToastService,
  ) {}

  async me(): Promise<User | null> {
    const {
      data: { user },
    } = await this.backendPort.spbClient.auth.getUser();

    return user;
  }

  async refreshCurrentUserProfile(): Promise<void> {
    const currentUser = await this.me();
    if (!currentUser) {
      this.authStore.profile = null;
      this.authStore.userSpecialPermissions = [];
      return;
    }

    const [profileResult, specialPermissionsResult] = await Promise.all([
      this.backendPort.spbClient
        .from("profiles")
        .select()
        .eq("user_id", currentUser.id),
      this.backendPort.spbClient
        .from("user_special_permissions")
        .select()
        .eq("user_id", currentUser.id),
    ]);

    if (profileResult.error || !profileResult.data) {
      this.toastService.error(t("messages.fetchProfileFailed"));
      this.authStore.profile = null;
    } else {
      this.authStore.profile = profileResult.data[0];
    }

    if (specialPermissionsResult.error || !specialPermissionsResult.data) {
      this.toastService.error(t("messages.fetchSpecialPermissionsFailed"));
      this.authStore.userSpecialPermissions = [];
      return;
    }

    this.authStore.userSpecialPermissions = specialPermissionsResult.data;
  }

  async updateCurrentUserProfile(profileDetail: ProfileDetail): Promise<void> {
    if (profileDetail.password.length >= 8) {
      const { error } = await this.backendPort.spbClient.auth.updateUser({
        password: profileDetail.password,
      });
      if (error) {
        this.toastService.error(t("messages.updatePasswordFailed"));
      }
    }

    const currentUser = await this.me();
    if (currentUser) {
      const { error } = await this.backendPort.spbClient
        .from("profiles")
        .update({
          name: profileDetail.name,
          birth_date: profileDetail.birthDate,
          work_start_date: profileDetail.workStartDate,
        })
        .eq("user_id", currentUser.id);

      if (error) {
        this.toastService.error(t("messages.updateProfileFailed"));
      }
    }

    await this.refreshCurrentUserProfile();
  }

  async updateWorldClockTimezones(timezones: string[]): Promise<boolean> {
    if (timezones.length > WORLD_CLOCK_MAX_TIMEZONES) {
      return false;
    }

    const currentUser = await this.me();
    const profile = this.authStore.profile;
    if (!currentUser || profile?.user_id !== currentUser.id) {
      return false;
    }

    // The saved list may have changed since this tab loaded it, so only
    // overwrite the row version the edit was based on.
    const { data, error } = await this.backendPort.spbClient
      .from("profiles")
      .update({ world_clock_timezones: timezones })
      .eq("user_id", currentUser.id)
      .eq("updated_at", profile.updated_at)
      .select();

    if (error) {
      this.toastService.error(t("messages.updateWorldClockFailed"));
      return false;
    }

    const updatedProfile = data?.[0];
    if (!updatedProfile) {
      this.toastService.error(t("messages.updateWorldClockConflict"));
      await this.refreshCurrentUserProfile();
      return false;
    }

    this.authStore.profile = updatedProfile;

    return true;
  }
}
