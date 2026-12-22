import type { Vehicle } from "../../types.js";
import type { VehicleState } from "../../../vkng/domain/vkng.js";

/**
 * Project the Wrynch vehicle record into VKNG's configuration-aware state.
 * Wrynch's technician-confirmed configuration is treated as the known current
 * configuration. Factory state is intentionally omitted until an authoritative
 * factory source is available; it is never copied from current state.
 */
export function toVkngVehicleState(vehicle: Vehicle, canonicalVehicleId: string): VehicleState {
  if (!canonicalVehicleId.trim()) throw new Error("A resolved canonical VKNG vehicle id is required.");
  if (!vehicle.id.trim()) throw new Error("Wrynch vehicle id is required.");
  if (!vehicle.vin.trim()) throw new Error("VIN is required to project a Wrynch vehicle into VKNG.");
  return {
    vehicleId: canonicalVehicleId,
    current: {
      ...vehicle.config,
      identity: {
        wrynchVehicleId: vehicle.id,
        vin: vehicle.vin,
        year: vehicle.year,
        make: vehicle.make,
        model: vehicle.model,
        trim: vehicle.trim,
        engine: vehicle.engine
      }
    }
  };
}
