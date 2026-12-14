-- CreateTable
CREATE TABLE "bridge_devices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "install_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "app_version" TEXT NOT NULL,
    "oauth_grant_id" TEXT,
    "last_seen_at" TIMESTAMP(3) NOT NULL,
    "signed_out_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bridge_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bridge_device_connectors" (
    "device_id" UUID NOT NULL,
    "connector" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "account_ref" TEXT,
    "account_label" TEXT,
    "next_run_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bridge_device_connectors_pkey" PRIMARY KEY ("device_id","connector")
);

-- CreateTable
CREATE TABLE "bridge_runs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "connector" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL,
    "finished_at" TIMESTAMP(3),
    "discovered" INTEGER NOT NULL DEFAULT 0,
    "imported" INTEGER NOT NULL DEFAULT 0,
    "enriched" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "error_code" TEXT,

    CONSTRAINT "bridge_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bridge_run_items" (
    "run_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "person_id" UUID,
    "outcome" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bridge_run_items_pkey" PRIMARY KEY ("run_id","kind","handle")
);

-- CreateIndex
CREATE INDEX "bridge_devices_user_id_last_seen_at_idx" ON "bridge_devices"("user_id", "last_seen_at");

-- CreateIndex
CREATE UNIQUE INDEX "bridge_devices_user_id_install_id_key" ON "bridge_devices"("user_id", "install_id");

-- CreateIndex
CREATE INDEX "bridge_runs_user_id_connector_started_at_id_idx" ON "bridge_runs"("user_id", "connector", "started_at" DESC, "id");

-- CreateIndex
CREATE INDEX "bridge_runs_started_at_idx" ON "bridge_runs"("started_at");

-- CreateIndex
CREATE INDEX "bridge_runs_device_id_idx" ON "bridge_runs"("device_id");

-- AddForeignKey
ALTER TABLE "bridge_devices" ADD CONSTRAINT "bridge_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bridge_device_connectors" ADD CONSTRAINT "bridge_device_connectors_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "bridge_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bridge_runs" ADD CONSTRAINT "bridge_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bridge_runs" ADD CONSTRAINT "bridge_runs_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "bridge_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bridge_run_items" ADD CONSTRAINT "bridge_run_items_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "bridge_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
