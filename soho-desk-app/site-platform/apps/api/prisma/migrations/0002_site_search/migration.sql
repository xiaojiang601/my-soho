CREATE TABLE "SiteSearch" (
 "id" TEXT PRIMARY KEY,
 "term" TEXT NOT NULL,
 "lang" TEXT NOT NULL,
 "scope" TEXT NOT NULL,
 "matches" INTEGER NOT NULL,
 "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "SiteSearch_created_idx" ON "SiteSearch"("created");
