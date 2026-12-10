-- CreateEnum
CREATE TYPE "TripExpenseKind" AS ENUM ('EXPENSE', 'SETTLEMENT');

-- CreateTable
CREATE TABLE "trip_expenses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "trip_id" UUID NOT NULL,
    "kind" "TripExpenseKind" NOT NULL DEFAULT 'EXPENSE',
    "title" VARCHAR(120),
    "amount" INTEGER NOT NULL,
    "spent_on" DATE NOT NULL,
    "note" VARCHAR(500),
    "paid_by_user_id" UUID NOT NULL,
    "created_by_user_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "trip_expenses_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_expenses_amount" CHECK ("amount" BETWEEN 1 AND 1000000000),
    CONSTRAINT "trip_expenses_version" CHECK ("version" >= 1),
    CONSTRAINT "trip_expenses_title" CHECK ("kind" = 'SETTLEMENT' OR "title" IS NOT NULL)
);

-- CreateTable
CREATE TABLE "trip_expense_shares" (
    "expense_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "trip_expense_shares_pkey" PRIMARY KEY ("expense_id","user_id"),
    CONSTRAINT "trip_expense_shares_amount" CHECK ("amount" >= 0)
);

-- CreateIndex
CREATE INDEX "trip_expenses_trip_id_spent_on_idx" ON "trip_expenses"("trip_id", "spent_on");

-- CreateIndex
CREATE INDEX "trip_expense_shares_user_id_idx" ON "trip_expense_shares"("user_id");

-- AddForeignKey
ALTER TABLE "trip_expenses" ADD CONSTRAINT "trip_expenses_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_expenses" ADD CONSTRAINT "trip_expenses_paid_by_user_id_fkey" FOREIGN KEY ("paid_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_expenses" ADD CONSTRAINT "trip_expenses_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_expense_shares" ADD CONSTRAINT "trip_expense_shares_expense_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "trip_expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_expense_shares" ADD CONSTRAINT "trip_expense_shares_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
