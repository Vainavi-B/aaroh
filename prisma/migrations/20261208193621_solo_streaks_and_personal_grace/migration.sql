-- AlterTable
ALTER TABLE "groups" ALTER COLUMN "daily_goal_minutes" SET DEFAULT 30;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "grace_minutes" INTEGER NOT NULL DEFAULT 180,
ADD COLUMN     "solo_current_streak" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "solo_last_closed_date" DATE,
ADD COLUMN     "solo_longest_streak" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "solo_progress" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "practice_date" DATE NOT NULL,
    "total_seconds" INTEGER NOT NULL DEFAULT 0,
    "goal_met" BOOLEAN NOT NULL DEFAULT false,
    "freeze_used" BOOLEAN NOT NULL DEFAULT false,
    "qualified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "solo_progress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "solo_progress_user_id_practice_date_key" ON "solo_progress"("user_id", "practice_date");

-- AddForeignKey
ALTER TABLE "solo_progress" ADD CONSTRAINT "solo_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
