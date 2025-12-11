'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import LiveLog from './LiveLog';

export default function ProjectPage() {
    const { id } = useParams();
    const [project, setProject] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const poll = setInterval(async () => {
            try {
                const res = await fetch(`http://localhost:3001/projects/${id}`);
                const data = await res.json();

                // Fetch files list
                try {
                    const filesRes = await fetch(`http://localhost:3001/projects/${id}/files`);
                    const filesList = await filesRes.json();
                    data.filesList = filesList;
                } catch (filesError) {
                    console.error("Failed to fetch files list", filesError);
                    data.filesList = []; // Default to empty
                }

                setProject(data);
                setLoading(false);

                if (data.status === 'COMPLETED' || data.status === 'FAILED') {
                    clearInterval(poll);
                }
            } catch (e) {
                console.error(e);
            }
        }, 10000);

        return () => clearInterval(poll);
    }, [id]);

    if (loading || !project) {
        return <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">Loading...</div>;
    }

    // Define steps
    const steps = [
        {
            key: 'UPLOADED', label: 'Uploaded', icon: (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg>
            )
        },
        {
            key: 'ANALYZING', label: 'Analyzing Data', icon: (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path></svg>
            )
        },
        {
            key: 'EXTRACTING', label: 'Data Extractor', icon: (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2"></path></svg>
            )
        },
        {
            key: 'SCRIPTING', label: 'Storytelling (AI)', icon: (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"></path></svg>
            )
        },
        {
            key: 'VISUALIZATION', label: 'Visualizing', icon: (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
            )
        },
        {
            key: 'RENDERING', label: 'Rendering Video', icon: (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg>
            )
        },
        {
            key: 'COMPLETED', label: 'Done', icon: (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
            )
        }
    ];

    const getStepStatus = (stepKey: string, currentStatus: string) => {
        const keys = steps.map(s => s.key);
        const currentIndex = keys.indexOf(currentStatus);
        const stepIndex = keys.indexOf(stepKey);

        if (currentStatus === 'FAILED') return stepIndex < currentIndex ? 'completed' : 'failed'; // Simplification
        if (currentIndex === -1 && currentStatus === 'FAILED') return 'error';

        if (stepIndex < currentIndex) return 'completed';
        if (stepIndex === currentIndex) return 'current';
        return 'upcoming';
    };

    // Extract Report HTML
    let reportHtml = '';
    try {
        if (project && project.rawExtractorOutput) {
            // Handle if it's double stringified
            const parsed = typeof project.rawExtractorOutput === 'string'
                ? JSON.parse(project.rawExtractorOutput)
                : project.rawExtractorOutput;
            reportHtml = parsed.detailed_report || '';
        }
    } catch (e) {
        console.error("Failed to parse report HTML", e);
    }

    return (
        <main className="min-h-screen bg-slate-950 text-white p-8 font-sans">
            <header className="mb-10 text-center">
                <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">Project Analysis</h1>
                <div className="mt-2 text-gray-400 text-sm font-mono">ID: {id}</div>
            </header>

            {/* Progress Stepper */}
            <div className="max-w-4xl mx-auto mb-16">
                <nav aria-label="Progress">
                    <ol role="list" className="overflow-hidden rounded-md items-center justify-between flex lg:border lg:border-gray-800 lg:bg-slate-900 lg:p-4">
                        {steps.map((step, stepIdx) => {
                            const status = project.status === 'FAILED' ? 'error' : getStepStatus(step.key, project.status);
                            const isCompleted = steps.findIndex(s => s.key === project.status) > stepIdx || project.status === 'COMPLETED';
                            const isCurrent = project.status === step.key;

                            return (
                                <li key={step.key} className={`relative overflow-hidden lg:flex-1 ${stepIdx !== steps.length - 1 ? 'border-b-0' : ''}`}>
                                    <div className={`border-b-4 lg:border-b-0 lg:border-t-4 py-4 px-4 flex flex-col items-center justify-center text-center
                        ${isCompleted ? 'border-blue-500' : isCurrent ? 'border-blue-500 animate-pulse' : 'border-gray-700'}
                    `}>
                                        <span className={`h-10 w-10 rounded-full flex items-center justify-center text-sm font-bold mb-2
                            ${isCompleted ? 'bg-blue-600 text-white' : isCurrent ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400'}
                        `}>
                                            {isCompleted ? (
                                                <svg className="w-6 h-6" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                                            ) : step.icon}
                                        </span>
                                        <span className={`text-sm font-medium ${isCurrent ? 'text-blue-400' : 'text-gray-400'}`}>{step.label}</span>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                </nav>
            </div>

            <div className="max-w-4xl mx-auto mb-10 p-6 bg-slate-900 border border-slate-800 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-300 mb-4 flex items-center">
                    <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                    Analysis Engine Log (Raw)
                </h3>

                <div className="bg-black/50 p-4 rounded-lg font-mono text-xs md:text-sm text-green-400 h-64 overflow-y-auto whitespace-pre-wrap border border-slate-800">
                    {project.files?.reportPath ? (
                        <LiveLog url={`http://localhost:3001/${project.files.reportPath}`} />
                    ) : (
                        <span className="text-gray-500 italic">Waiting for analysis engine...</span>
                    )}
                </div>
            </div>

            {/* Developer Debug Log */}
            <details className="max-w-4xl mx-auto mb-10 p-6 bg-slate-900 border border-slate-800 rounded-lg group">
                <summary className="text-lg font-semibold text-gray-300 cursor-pointer flex items-center justify-between">
                    <span>Developer Debug Log</span>
                    <svg className="w-5 h-5 transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                </summary>
                <div className="mt-4 space-y-6">
                    <div>
                        <h4 className="text-blue-400 font-bold mb-2 text-sm uppercase tracking-wider">Step 1: Anthropic Raw Output</h4>
                        <div className="bg-black/80 p-4 rounded border border-gray-700 overflow-x-auto max-h-96">
                            <pre className="text-xs text-green-300 font-mono whitespace-pre-wrap">
                                {project.rawAnthropicOutput ?
                                    (project.rawAnthropicOutput.startsWith('{') || project.rawAnthropicOutput.startsWith('[')
                                        ? JSON.stringify(JSON.parse(project.rawAnthropicOutput), null, 2)
                                        : project.rawAnthropicOutput)
                                    : 'Waiting for Step 1 completion...'}
                            </pre>
                        </div>
                    </div>
                    <div>
                        <h4 className="text-yellow-400 font-bold mb-2 text-sm uppercase tracking-wider">Step 2: Data Extractor Output</h4>
                        <div className="bg-black/80 p-4 rounded border border-gray-700 overflow-x-auto max-h-96">
                            <pre className="text-xs text-yellow-300 font-mono whitespace-pre-wrap">
                                {project.rawExtractorOutput ?
                                    (project.rawExtractorOutput.startsWith('{') || project.rawExtractorOutput.startsWith('[')
                                        ? JSON.stringify(JSON.parse(project.rawExtractorOutput), null, 2)
                                        : project.rawExtractorOutput)
                                    : 'Waiting for Step 2 completion...'}
                            </pre>
                        </div>
                    </div>
                    <div>
                        <h4 className="text-purple-400 font-bold mb-2 text-sm uppercase tracking-wider">Step 3: Storyteller Raw Output</h4>
                        <div className="bg-black/80 p-4 rounded border border-gray-700 overflow-x-auto max-h-96">
                            <pre className="text-xs text-pink-300 font-mono whitespace-pre-wrap">
                                {project.rawStorytellerOutput ?
                                    (project.rawStorytellerOutput.startsWith('{') || project.rawStorytellerOutput.startsWith('[')
                                        ? JSON.stringify(JSON.parse(project.rawStorytellerOutput), null, 2)
                                        : project.rawStorytellerOutput)
                                    : 'Waiting for Step 2 completion...'}
                            </pre>
                        </div>
                    </div>
                </div>
            </details>

            {/* Analysis Package Files - Only show after Step 2 (EXTRACTING) is complete, i.e., SCRIPTING or later */}
            {['SCRIPTING', 'VISUALIZATION', 'RENDERING', 'COMPLETED', 'FAILED'].includes(project.status) && (
                <div className="max-w-4xl mx-auto mb-16">
                    <h3 className="text-xl font-bold text-gray-200 mb-6 flex items-center">
                        <svg className="w-6 h-6 mr-2 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>
                        Analysis Package (Files)
                    </h3>

                    {project.filesList === undefined ? (
                        <div className="bg-slate-900 border border-slate-800 rounded-lg p-8 text-center text-gray-500 italic">
                            Loading files...
                        </div>
                    ) : project.filesList.length === 0 ? (
                        <div className="bg-slate-900 border border-slate-800 rounded-lg p-8 text-center text-gray-500">
                            No files generated yet.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {project.filesList.map((file: any) => (
                                <div key={file.fileName} className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden hover:border-blue-500/50 transition-all group flex flex-col">
                                    {file.fileType === 'image' ? (
                                        <div className="h-48 w-full bg-slate-950 p-2 flex items-center justify-center overflow-hidden border-b border-slate-800 relative">
                                            <img
                                                src={`http://localhost:3001${file.downloadUrl}`}
                                                alt={file.fileName}
                                                className="max-h-full max-w-full object-contain rounded transition-transform group-hover:scale-105"
                                            />
                                        </div>
                                    ) : (
                                        <div className="h-24 w-full bg-slate-950 flex items-center justify-center border-b border-slate-800">
                                            <span className="text-4xl" role="img" aria-label={file.fileType}>
                                                {file.fileType === 'video' ? '🎬' : '📄'}
                                            </span>
                                        </div>
                                    )}

                                    <div className="p-4 flex items-center justify-between mt-auto">
                                        <div className="min-w-0 flex-1 mr-4">
                                            <p className="text-sm font-medium text-gray-200 truncate" title={file.fileName}>{file.fileName}</p>
                                            <p className="text-xs text-gray-500 uppercase">{file.fileType}</p>
                                        </div>
                                        <div className="flex space-x-2 flex-shrink-0">
                                            <a
                                                href={`http://localhost:3001${file.downloadUrl}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="p-2 bg-blue-600/20 text-blue-400 rounded hover:bg-blue-600 hover:text-white transition-colors"
                                                title="Download"
                                                download
                                            >
                                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                                            </a>
                                            <button
                                                onClick={() => {
                                                    const url = `http://localhost:3001${file.downloadUrl}`;
                                                    navigator.clipboard.writeText(url);
                                                    alert('Link copied to clipboard!');
                                                }}
                                                className="p-2 bg-gray-700/50 text-gray-400 rounded hover:bg-gray-700 hover:text-gray-200 transition-colors"
                                                title="Copy Link"
                                            >
                                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {project.status === 'FAILED' && project.error && (
                <div className="max-w-3xl mx-auto mb-10 p-4 bg-red-900/50 border border-red-700 rounded-lg text-red-200">
                    <div className="flex items-center mb-2">
                        <svg className="w-6 h-6 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        <p className="font-bold text-lg">Analysis Failed</p>
                    </div>
                    <code className="text-sm block mt-2 bg-black/30 p-4 rounded whitespace-pre-wrap font-mono">{project.error}</code>
                </div>
            )}

            {(project.status === 'COMPLETED' || reportHtml) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-6xl mx-auto">
                    <div className="bg-slate-900 p-6 rounded-xl border border-slate-800 shadow-2xl">
                        <h2 className="text-xl font-semibold mb-4 text-blue-300 flex items-center">
                            <svg className="w-6 h-6 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                            Video Presentation
                        </h2>
                        {project.files?.videoUrl ? (
                            <video controls src={project.files.videoUrl} className="w-full rounded-lg shadow-lg border border-slate-700" />
                        ) : (
                            <div className="h-64 flex flex-col items-center justify-center bg-black/50 rounded-lg border border-slate-700 text-gray-500">
                                <svg className="w-10 h-10 mb-2 opacity-50 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                                <span>{project.status === 'COMPLETED' ? 'Video generation failed' : 'Rendering video...'}</span>
                            </div>
                        )}
                    </div>

                    <div className="bg-slate-900 p-6 rounded-xl border border-slate-800 shadow-2xl">
                        <h2 className="text-xl font-semibold mb-4 text-purple-300 flex items-center">
                            <svg className="w-6 h-6 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                            Deep Dive Report
                        </h2>
                        <div className="prose prose-invert max-w-none">
                            <div className="bg-black/20 p-6 rounded-lg border border-slate-800 mb-4 text-gray-200 leading-relaxed">
                                {reportHtml ? (
                                    <div dangerouslySetInnerHTML={{ __html: reportHtml }} className="prose prose-invert prose-lg max-w-none" />
                                ) : (
                                    <span className="text-gray-500 italic">Report generation pending...</span>
                                )}
                            </div>

                            <div className="grid grid-cols-1 gap-4 mt-6">
                                {/* Placeholder for charts. In production we'd list them from AnalysisResult */}
                                <div className="flex items-center justify-center p-8 border border-dashed border-gray-700 rounded-lg text-gray-500">
                                    Extended Charts & Data Tables
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}
