-- The lists of a contact are read and deleted by contact. Their foreign keys had no index.
CREATE INDEX "people_addresses_person_id_idx" ON "people_addresses"("person_id");
CREATE INDEX "people_emails_person_id_idx" ON "people_emails"("person_id");
CREATE INDEX "people_important_dates_person_id_idx" ON "people_important_dates"("person_id");
CREATE INDEX "people_phones_person_id_idx" ON "people_phones"("person_id");
CREATE INDEX "people_socials_person_id_idx" ON "people_socials"("person_id");

-- One map pin lookup for one address (docs/adr/0050).
CREATE TYPE "address_geocode_status" AS ENUM ('pending', 'found', 'not_found', 'kept');

CREATE TABLE "address_geocode_queue" (
    "address_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "status" "address_geocode_status" NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "failed_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "address_geocode_queue_pkey" PRIMARY KEY ("address_id")
);

CREATE INDEX "address_geocode_queue_user_id_status_idx" ON "address_geocode_queue"("user_id", "status");
CREATE INDEX "address_geocode_queue_status_next_attempt_at_idx" ON "address_geocode_queue"("status", "next_attempt_at");

ALTER TABLE "address_geocode_queue" ADD CONSTRAINT "address_geocode_queue_address_id_fkey" FOREIGN KEY ("address_id") REFERENCES "people_addresses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "address_geocode_queue" ADD CONSTRAINT "address_geocode_queue_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
