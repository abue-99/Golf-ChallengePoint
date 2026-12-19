-- DGV framework (RTK): development stage, training types, tests, profiles
ALTER TABLE "users" ADD COLUMN "developmentStage" TEXT;

ALTER TABLE "training_lessons"
  ADD COLUMN "trainingType" TEXT,
  ADD COLUMN "sections" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "variants" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "moduleTags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "pressureTags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "templateKey" TEXT;
CREATE INDEX "training_lessons_coachId_templateKey_idx" ON "training_lessons"("coachId", "templateKey");

ALTER TABLE "golf_rounds"
  ADD COLUMN "upDownShortAttempts" INTEGER,
  ADD COLUMN "upDownShortSaves" INTEGER,
  ADD COLUMN "upDownMidAttempts" INTEGER,
  ADD COLUMN "upDownMidSaves" INTEGER,
  ADD COLUMN "birdieRangePutts" INTEGER,
  ADD COLUMN "birdieRangeHoled" INTEGER;

CREATE TABLE "test_results" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "enteredById" TEXT NOT NULL,
    "testKey" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "measuredOn" DATE NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "test_results_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "test_results_playerId_testKey_measuredOn_idx" ON "test_results"("playerId", "testKey", "measuredOn");
ALTER TABLE "test_results"
ADD CONSTRAINT "test_results_playerId_fkey"
FOREIGN KEY ("playerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "test_results"
ADD CONSTRAINT "test_results_enteredById_fkey"
FOREIGN KEY ("enteredById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "competence_profiles" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "coachId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "periodFrom" DATE NOT NULL,
    "periodTo" DATE NOT NULL,
    "ratings" JSONB NOT NULL DEFAULT '{}',
    "summary" TEXT,
    "focus" TEXT,
    "trainingGoalReached" BOOLEAN,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "competence_profiles_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "competence_profiles_playerId_periodTo_idx" ON "competence_profiles"("playerId", "periodTo");
ALTER TABLE "competence_profiles"
ADD CONSTRAINT "competence_profiles_playerId_fkey"
FOREIGN KEY ("playerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "competence_profiles"
ADD CONSTRAINT "competence_profiles_coachId_fkey"
FOREIGN KEY ("coachId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
