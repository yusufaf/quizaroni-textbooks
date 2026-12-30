export const fetchPage = async (url: string): Promise<string> => {
    for (let attempt = 1; ; attempt++) {
        try {
            const response = await fetch(url, {
                headers: { 'User-Agent': 'open-textbook-glossaries/1.0' },
                signal: AbortSignal.timeout(30_000),
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.text();
        } catch (error) {
            if (attempt === 3) throw new Error(`${url}: ${error}`);
            await Bun.sleep(attempt * 2000);
        }
    }
};
