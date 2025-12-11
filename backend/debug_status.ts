import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkStatus() {
    const latestProject = await prisma.project.findFirst({
        orderBy: { createdAt: 'desc' },
        include: { segments: true, files: true }
    });

    if (!latestProject) {
        console.log('No projects found.');
        return;
    }

    console.log('--- LATEST PROJECT ---');
    console.log(`ID: ${latestProject.id}`);
    console.log(`Status: ${latestProject.status}`);
    console.log(`Error: ${latestProject.error || 'None'}`);
    console.log(`Created: ${latestProject.createdAt}`);
    console.log(`Updated: ${latestProject.updatedAt}`);
    console.log(`Segments: ${latestProject.segments.length}`);

    if (latestProject.segments.length > 0) {
        console.log('--- SEGMENTS STATUS ---');
        latestProject.segments.forEach(s => {
            console.log(`Part ${s.part}: Image URL: ${s.imageUrl ? 'YES' : 'NO'}`);
        });
    }
}

checkStatus()
    .catch(e => console.error(e))
    .finally(async () => await prisma.$disconnect());
