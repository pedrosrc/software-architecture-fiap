DROP INDEX "Vehicle_vin_key";
DROP INDEX "Vehicle_licensePlate_key";

CREATE UNIQUE INDEX "Vehicle_vin_active_key" ON "Vehicle"("vin") WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX "Vehicle_licensePlate_active_key" ON "Vehicle"("licensePlate") WHERE "deletedAt" IS NULL;
