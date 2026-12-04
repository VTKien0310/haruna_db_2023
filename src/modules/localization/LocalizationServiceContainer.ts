import { LocaleService } from "@/modules/localization/services/LocaleService";
import { useHarunaUiService } from "@/libs/ui";

const useLocaleService = () => {
  const ui = useHarunaUiService();
  return new LocaleService(
    document,
    () => window.localStorage,
    (message) => {
      ui.toast({ message, color: "error" });
    },
  );
};

export { useLocaleService };
