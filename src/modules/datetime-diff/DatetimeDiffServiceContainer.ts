import { TimezoneConversionService } from "@/modules/timezone/services/TimezoneConversionService";
import { DatetimeDiffCalculationService } from "./services/DatetimeDiffCalculationService";

const useDatetimeDiffCalculationService = () =>
  new DatetimeDiffCalculationService(new TimezoneConversionService());

export { useDatetimeDiffCalculationService };
