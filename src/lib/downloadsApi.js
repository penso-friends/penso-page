const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

function isConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function getHeaders() {
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
  };

  if (SUPABASE_ANON_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  }

  return headers;
}

export async function fetchDownloadCount(signal) {
  if (!isConfigured()) return null;

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_download_count`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({}),
      signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const num = Number(data);
    return Number.isFinite(num) ? num : null;
  } catch {
    return null;
  }
}

export async function recordDownload({ platform, fileKey, fileName, version }) {
  if (!isConfigured() || !platform || !fileKey || !fileName) return null;

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/record_download`, {
      method: 'POST',
      headers: getHeaders(),
      keepalive: true,
      body: JSON.stringify({
        p_platform: platform,
        p_file_key: fileKey,
        p_file_name: fileName,
        p_version: version || null,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const num = Number(data);
    return Number.isFinite(num) ? num : null;
  } catch {
    return null;
  }
}
