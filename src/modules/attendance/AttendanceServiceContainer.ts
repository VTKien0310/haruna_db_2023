import { backendPort } from "@/ports/backend/BackendPort";
import {
  useModalService,
  useToastService,
} from "@/modules/master/MasterServiceContainer";
import { AttendanceService } from "./services/AttendanceService";
import { AttendancePresentationService } from "./services/AttendancePresentationService";
import { AttendanceFormService } from "./services/AttendanceFormService";
import { AttendanceAccessService } from "./services/AttendanceAccessService";
import { AttendanceForecastService } from "./services/AttendanceForecastService";

export const useAttendancePresentationService = () =>
  new AttendancePresentationService();
export const useAttendanceFormService = () =>
  new AttendanceFormService(useAttendancePresentationService());
export const useAttendanceAccessService = () =>
  new AttendanceAccessService(backendPort);
export const useAttendanceForecastService = () =>
  new AttendanceForecastService(backendPort, useAttendanceFormService());
export const useAttendanceService = () => {
  const presentation = useAttendancePresentationService();
  return new AttendanceService(
    backendPort,
    useToastService(),
    presentation,
    new AttendanceFormService(presentation),
    useModalService(),
  );
};
