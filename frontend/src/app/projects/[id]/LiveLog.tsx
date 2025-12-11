'use client';

import { useEffect, useState } from 'react';

export default function LiveLog({ url }: { url: string }) {
    const [content, setContent] = useState('Fetching log...');

    useEffect(() => {
        let active = true;
        const fetchLog = async () => {
            try {
                const res = await fetch(url);
                if (res.ok) {
                    const text = await res.text();
                    if (active) setContent(text);
                } else {
                    if (active) setContent(`Waiting for logs... (${res.status})`);
                }
            } catch (e) {
                if (active) setContent('Connecting to log stream...');
            }
        };

        fetchLog();
        const interval = setInterval(fetchLog, 3000); // Poll log every 3s
        return () => { active = false; clearInterval(interval); };
    }, [url]);

    return <>{content}</>;
}
