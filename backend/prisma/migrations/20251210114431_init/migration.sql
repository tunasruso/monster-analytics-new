-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('UPLOADED', 'ANALYZING', 'SCRIPTING', 'RENDERING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "ProjectStatus" NOT NULL DEFAULT 'UPLOADED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectFiles" (
    "id" TEXT NOT NULL,
    "csvPath" TEXT NOT NULL,
    "reportPath" TEXT,
    "videoUrl" TEXT,
    "projectId" TEXT NOT NULL,

    CONSTRAINT "ProjectFiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalysisSegment" (
    "id" TEXT NOT NULL,
    "part" INTEGER NOT NULL,
    "transcript" TEXT NOT NULL,
    "visualPrompt" TEXT NOT NULL,
    "imageUrl" TEXT,
    "projectId" TEXT NOT NULL,

    CONSTRAINT "AnalysisSegment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProjectFiles_projectId_key" ON "ProjectFiles"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "AnalysisSegment_projectId_part_key" ON "AnalysisSegment"("projectId", "part");

-- AddForeignKey
ALTER TABLE "ProjectFiles" ADD CONSTRAINT "ProjectFiles_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalysisSegment" ADD CONSTRAINT "AnalysisSegment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
