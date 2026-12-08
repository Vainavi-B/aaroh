-- CreateEnum
CREATE TYPE "contact_request_status" AS ENUM ('PENDING', 'APPROVED', 'DECLINED', 'CANCELLED');

-- CreateTable
CREATE TABLE "contact_requests" (
    "id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "target_id" UUID NOT NULL,
    "introduction" TEXT NOT NULL,
    "from_location" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "contact_request_status" NOT NULL DEFAULT 'PENDING',
    "shared_contact" TEXT,
    "responded_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "contact_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contact_requests_target_id_status_created_at_idx" ON "contact_requests"("target_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "contact_requests_requester_id_status_created_at_idx" ON "contact_requests"("requester_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "contact_requests_requester_id_target_id_idx" ON "contact_requests"("requester_id", "target_id");

-- AddForeignKey
ALTER TABLE "contact_requests" ADD CONSTRAINT "contact_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_requests" ADD CONSTRAINT "contact_requests_target_id_fkey" FOREIGN KEY ("target_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
