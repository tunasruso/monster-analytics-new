import {
    Controller,
    Post,
    UseInterceptors,
    UploadedFile,
    Get,
    Param,
    BadRequestException,
    Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { ProjectsService } from './projects.service';
import { diskStorage } from 'multer';
import { extname } from 'path';

@Controller('projects')
export class ProjectsController {
    constructor(private readonly projectsService: ProjectsService) { }

    @Post('upload')
    @UseInterceptors(
        FileInterceptor('file', {
            storage: diskStorage({
                destination: './public/uploads',
                filename: (req, file, cb) => {
                    const randomName = Array(32)
                        .fill(null)
                        .map(() => Math.round(Math.random() * 16).toString(16))
                        .join('');
                    return cb(null, `${randomName}${extname(file.originalname)}`);
                },
            }),
            fileFilter: (req, file, cb) => {
                if (!file.originalname.match(/\.(csv)$/)) {
                    return cb(new BadRequestException('Only CSV files are allowed!'), false);
                }
                cb(null, true);
            },
        }),
    )
    async uploadCsv(@UploadedFile() file: Express.Multer.File) {
        if (!file) {
            throw new BadRequestException('File is required');
        }
        return this.projectsService.createProject(file.path);
    }

    @Get(':id')
    async getProject(@Param('id') id: string) {
        return this.projectsService.getProject(id);
    }

    @Get(':id/files')
    async getProjectFiles(@Param('id') id: string) {
        return this.projectsService.getProjectFiles(id);
    }

    @Get('download/:id/:filename')
    async downloadFile(@Param('id') id: string, @Param('filename') filename: string, @Res() res: Response) {
        const path = require('path');
        const fs = require('fs');
        let filePath = path.join(process.cwd(), 'uploads', 'output', id, filename);

        if (!fs.existsSync(filePath)) {
            // Check legacy path
            const legacyPath = path.join(process.cwd(), 'public', 'uploads', id, filename);
            if (fs.existsSync(legacyPath)) {
                filePath = legacyPath;
            } else {
                // If demanding debug.log but it doesn't exist yet, return a waiting message instead of error
                if (filename === 'debug.log') {
                    res.set('Content-Type', 'text/plain');
                    res.send('Connecting to job log...');
                    return;
                }
                throw new BadRequestException('File not found');
            }
        }

        res.download(filePath, filename);
    }
}
