export type YoutubeLiveResult = { isLive: boolean; videoId?: string; uncertain?: boolean };

function livePageUrl(channelId: string): string {
  let cleanId = channelId.trim();
  let url = '';

  if (cleanId.includes('youtube.com/')) {
    try {
      const urlObj = new URL(cleanId);
      const pathParts = urlObj.pathname.split('/').filter(Boolean);
      if (pathParts[0] === 'channel' && pathParts[1]) {
        cleanId = pathParts[1];
      } else if (pathParts[0] === 'c' && pathParts[1]) {
        return `https://www.youtube.com/c/${pathParts[1]}/live`;
      } else if (pathParts[0]?.startsWith('@')) {
        cleanId = pathParts[0];
      } else {
        cleanId = pathParts[0];
      }
    } catch {
      // keep cleanId
    }
  }

  if (cleanId.startsWith('@')) {
    url = `https://www.youtube.com/${cleanId}/live`;
  } else if (cleanId.startsWith('UC') && cleanId.length > 15) {
    url = `https://www.youtube.com/channel/${cleanId}/live`;
  } else {
    url = `https://www.youtube.com/@${cleanId}/live`;
  }

  return url;
}

function parseLiveHtml(raw: string): YoutubeLiveResult {
  const html = raw.replace(/\\u0026/g, '&').replace(/\\"/g, '"').replace(/\\\//g, '/');
  if (!html.includes('ytInitialData') && !html.includes('liveBroadcastDetails')) {
    return { isLive: false, uncertain: true };
  }

  const canonical = html.match(/rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})"/)?.[1];
  const embedded = html.match(/"videoDetails":\{[^}]*"videoId":"([a-zA-Z0-9_-]{11})"/)?.[1];
  const videoId = canonical || embedded;
  const details = html.match(/"liveBroadcastDetails"\s*:\s*\{([^{}]*)\}/)?.[1] || '';

  // A finished broadcast still has isLiveBroadcast. Only isLiveNow means it is on right now.
  if (/"isLiveNow"\s*:\s*false/.test(details) || /"endTimestamp"\s*:/.test(details)) {
    return { isLive: false };
  }

  if (/"isLiveNow"\s*:\s*true/.test(details) && videoId) {
    return { isLive: true, videoId };
  }

  if (
    videoId &&
    /"isLiveNow"\s*:\s*true/.test(html) &&
    /"liveBroadcastContent"\s*:\s*"live"/.test(html)
  ) {
    return { isLive: true, videoId };
  }

  return { isLive: false };
}

export async function checkYouTubeLive(channelId: string): Promise<YoutubeLiveResult> {
  const url = livePageUrl(channelId);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-IN,en;q=0.9',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { isLive: false, uncertain: true };
    return parseLiveHtml(await res.text());
  } catch {
    return { isLive: false, uncertain: true };
  }
}
