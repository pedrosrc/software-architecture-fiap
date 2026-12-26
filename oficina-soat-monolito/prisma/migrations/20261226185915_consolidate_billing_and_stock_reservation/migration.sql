CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "Service_Order" ADD COLUMN     "stockReservationId" TEXT,
ADD COLUMN     "quotedAmount" DOUBLE PRECISION,
ADD COLUMN     "stockReservedAt" TIMESTAMP(3);

ALTER TABLE "Service_Order_Status_History" ADD COLUMN     "observation" TEXT;

CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "gatewayPaymentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Payment_proposalId_key" ON "Payment"("proposalId");

ALTER TABLE "Service_Order" ADD CONSTRAINT "Service_Order_stockReservationId_fkey" FOREIGN KEY ("stockReservationId") REFERENCES "StockTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "Proposal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

UPDATE "Service_Order" AS "order"
SET "quotedAmount" = (
  SELECT COALESCE(SUM("service"."price"), 0)
  FROM "Service_ServiceOrder" AS "link"
  JOIN "Service" AS "service" ON "service"."id" = "link"."serviceId"
  WHERE "link"."serviceOrderId" = "order"."id"
)
WHERE "order"."proposalId" IS NOT NULL;

UPDATE "User" AS "target"
SET "email" = LOWER(BTRIM("target"."email", E' \t\n\r\f\u000B\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF'))
WHERE "target"."email" <> LOWER(BTRIM("target"."email", E' \t\n\r\f\u000B\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF'))
  AND NOT EXISTS (
    SELECT 1 FROM "User" AS "other"
    WHERE "other"."id" <> "target"."id" AND LOWER(BTRIM("other"."email", E' \t\n\r\f\u000B\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF')) = LOWER(BTRIM("target"."email", E' \t\n\r\f\u000B\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF'))
  );

UPDATE "Vehicle" AS "target"
SET "licensePlate" = UPPER(REGEXP_REPLACE("target"."licensePlate", '[^a-zA-Z0-9]', '', 'g'))
WHERE "target"."licensePlate" <> UPPER(REGEXP_REPLACE("target"."licensePlate", '[^a-zA-Z0-9]', '', 'g'))
  AND NOT EXISTS (
    SELECT 1 FROM "Vehicle" AS "other"
    WHERE "other"."id" <> "target"."id"
      AND UPPER(REGEXP_REPLACE("other"."licensePlate", '[^a-zA-Z0-9]', '', 'g'))
        = UPPER(REGEXP_REPLACE("target"."licensePlate", '[^a-zA-Z0-9]', '', 'g'))
  );

DO $$
DECLARE
  duplicated_emails INTEGER;
  duplicated_plates INTEGER;
BEGIN
  SELECT COUNT(*) INTO duplicated_emails FROM (
    SELECT 1 FROM "User"
    GROUP BY LOWER(BTRIM("email", E' \t\n\r\f\u000B\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF'))
    HAVING COUNT(*) > 1
  ) AS "groups";

  SELECT COUNT(*) INTO duplicated_plates FROM (
    SELECT 1 FROM "Vehicle"
    GROUP BY UPPER(REGEXP_REPLACE("licensePlate", '[^a-zA-Z0-9]', '', 'g'))
    HAVING COUNT(*) > 1
  ) AS "groups";

  IF duplicated_emails > 0 OR duplicated_plates > 0 THEN
    RAISE WARNING 'Registros duplicados mantidos sem normalizacao: % e-mail(s) e % placa(s)', duplicated_emails, duplicated_plates;
  END IF;
END $$;
