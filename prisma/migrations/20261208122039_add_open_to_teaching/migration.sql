-- AlterTable
ALTER TABLE "user_profiles" ADD COLUMN     "open_to_teaching" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "user_profiles_is_public_idx" ON "user_profiles"("is_public");
