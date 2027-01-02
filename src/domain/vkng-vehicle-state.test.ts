import test from "node:test";
import assert from "node:assert/strict";
import { toVkngVehicleState } from "./adapters/vkng/vehicle-state.js";
import type { Vehicle } from "./types.js";

const vehicle: Vehicle = {
  id: "wrynch-vehicle-1",
  vin: "1A2B3C4D5E6F78901",
  year: 2015,
  make: "Volkswagen",
  model: "Passat",
  trim: "SE",
  engine: "2.0T",
  customer: "Test customer",
  config: {
    powertrain: "gasoline", drivetrain: "fwd", transmission: "automatic",
    rearBrakes: "disc", steering: "rack", hydraulicSteering: true,
    frontSuspension: "strut", rearSuspension: "shock", rearSprings: "coil",
    frontCvAxles: true, independentRearDrive: false, frontDiff: false,
    rearDiff: false, transferCase: false, twoPieceDriveshaft: false,
    solidAxle: false, timing: "chain", fogLamps: true, rearWiper: true,
    cabinFilter: true, fuelFilter: false, chargePort: null
  }
};

test("Wrynch vehicle projection preserves current configuration and identity", () => {
  const state = toVkngVehicleState(vehicle, "vkng:vehicle/123");
  assert.equal(state.vehicleId, "vkng:vehicle/123");
  assert.equal(state.current?.drivetrain, "fwd");
  assert.deepEqual(state.current?.identity, {
    wrynchVehicleId: vehicle.id, vin: vehicle.vin, year: vehicle.year,
    make: vehicle.make, model: vehicle.model, trim: vehicle.trim, engine: vehicle.engine
  });
});

test("Wrynch projection does not fabricate factory configuration", () => {
  const state = toVkngVehicleState(vehicle, "vkng:vehicle/123");
  assert.equal(state.factory, undefined);
});

test("projection requires a resolved canonical vehicle identifier", () => {
  assert.throws(() => toVkngVehicleState(vehicle, " "));
});
