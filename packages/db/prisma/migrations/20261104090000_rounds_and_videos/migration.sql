-- Round statistics
CREATE TABLE "golf_rounds" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "enteredById" TEXT NOT NULL,
    "tournamentId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'PRACTICE',
    "playedOn" DATE NOT NULL,
    "course" TEXT,
    "holes" INTEGER NOT NULL DEFAULT 18,
    "score" INTEGER NOT NULL,
    "par" INTEGER,
    "fairwaysHit" INTEGER,
    "fairwaysTotal" INTEGER,
    "greensInReg" INTEGER,
    "putts" INTEGER,
    "puttsOnGir" INTEGER,
    "onePutts" INTEGER,
    "threePutts" INTEGER,
    "sandAttempts" INTEGER,
    "sandSaves" INTEGER,
    "upDownAttempts" INTEGER,
    "upDownSaves" INTEGER,
    "penalties" INTEGER,
    "eagles" INTEGER,
    "birdies" INTEGER,
    "pars" INTEGER,
    "bogeys" INTEGER,
    "doubleBogeys" INTEGER,
    "worse" INTEGER,
    "conditions" TEXT,
    "temperatureC" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "golf_rounds_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "golf_rounds_playerId_playedOn_idx" ON "golf_rounds"("playerId", "playedOn");

ALTER TABLE "golf_rounds"
ADD CONSTRAINT "golf_rounds_playerId_fkey"
FOREIGN KEY ("playerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "golf_rounds"
ADD CONSTRAINT "golf_rounds_enteredById_fkey"
FOREIGN KEY ("enteredById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "golf_rounds"
ADD CONSTRAINT "golf_rounds_tournamentId_fkey"
FOREIGN KEY ("tournamentId") REFERENCES "tournaments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Player videos
CREATE TABLE "player_videos" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "durationSec" DOUBLE PRECISION,
    "hasThumbnail" BOOLEAN NOT NULL DEFAULT false,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "player_videos_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "player_videos_storageKey_key" ON "player_videos"("storageKey");
CREATE INDEX "player_videos_playerId_createdAt_idx" ON "player_videos"("playerId", "createdAt");

ALTER TABLE "player_videos"
ADD CONSTRAINT "player_videos_playerId_fkey"
FOREIGN KEY ("playerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "player_videos"
ADD CONSTRAINT "player_videos_uploadedById_fkey"
FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "video_comments" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "atSeconds" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "video_comments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "video_comments_videoId_createdAt_idx" ON "video_comments"("videoId", "createdAt");

ALTER TABLE "video_comments"
ADD CONSTRAINT "video_comments_videoId_fkey"
FOREIGN KEY ("videoId") REFERENCES "player_videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "video_comments"
ADD CONSTRAINT "video_comments_authorId_fkey"
FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
