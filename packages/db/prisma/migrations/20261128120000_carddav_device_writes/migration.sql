-- Mass-change guard log: one row per device create, edit or delete.
--
-- The guard counts the rows of the last window and pauses the device when a limit is crossed.
-- It lives in Postgres so a Redis outage cannot turn the guard off.

-- CreateTable
CREATE TABLE "carddav_device_writes" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "carddav_device_writes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "carddav_device_writes_kind_check" CHECK ("kind" IN ('create', 'edit', 'delete'))
);

-- CreateIndex
CREATE INDEX "carddav_device_writes_device_id_created_at_idx" ON "carddav_device_writes"("device_id", "created_at");

-- AddForeignKey
ALTER TABLE "carddav_device_writes" ADD CONSTRAINT "carddav_device_writes_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "carddav_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
