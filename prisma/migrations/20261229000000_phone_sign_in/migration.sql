-- Sign-in with a phone number. Only adds: two empty columns and one index.
ALTER TABLE "user" ADD COLUMN "phoneNumber" TEXT,
ADD COLUMN "phoneNumberVerified" BOOLEAN DEFAULT false;

CREATE UNIQUE INDEX "user_phoneNumber_key" ON "user"("phoneNumber");
