-- To-dos for players and coaches
CREATE TABLE "todos" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "assigneeId" TEXT NOT NULL,
    "teamId" TEXT,
    "aboutPlayerId" TEXT,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "dueAt" TIMESTAMP(3),
    "allDay" BOOLEAN NOT NULL DEFAULT true,
    "linkType" TEXT,
    "linkId" TEXT,
    "linkTitle" TEXT,
    "linkStart" TIMESTAMP(3),
    "checklist" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "doneAt" TIMESTAMP(3),
    "doneNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "todos_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "todos_assigneeId_status_dueAt_idx" ON "todos"("assigneeId", "status", "dueAt");
CREATE INDEX "todos_groupId_idx" ON "todos"("groupId");
CREATE INDEX "todos_createdById_createdAt_idx" ON "todos"("createdById", "createdAt");

ALTER TABLE "todos"
ADD CONSTRAINT "todos_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "todos"
ADD CONSTRAINT "todos_assigneeId_fkey"
FOREIGN KEY ("assigneeId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "todos"
ADD CONSTRAINT "todos_teamId_fkey"
FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "todos"
ADD CONSTRAINT "todos_aboutPlayerId_fkey"
FOREIGN KEY ("aboutPlayerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "todo_checks" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemKey" TEXT NOT NULL,
    "doneAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "todo_checks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "todo_checks_userId_itemKey_key" ON "todo_checks"("userId", "itemKey");

ALTER TABLE "todo_checks"
ADD CONSTRAINT "todo_checks_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
