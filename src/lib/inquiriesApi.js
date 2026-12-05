const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function getHeaders(extra = {}) {
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    ...extra,
  };

  // Legacy anon keys (JWT) also use Authorization Bearer; new sb_publishable_ keys only use apikey
  if (SUPABASE_ANON_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  }

  return headers;
}

export async function fetchInquiries(signal) {
  if (!isSupabaseConfigured()) {
    return null;
  }

  // 비밀글 마스킹을 지원하는 RPC 우선 호출
  const rpcUrl = `${SUPABASE_URL}/rest/v1/rpc/get_public_inquiries`;
  const rpcRes = await fetch(rpcUrl, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({}),
    signal,
  });

  if (rpcRes.ok) {
    return rpcRes.json();
  }

  // 아직 새 SQL이 적용되지 않은 환경 호환용 fallback
  if (rpcRes.status === 404) {
    const legacyUrl = `${SUPABASE_URL}/rest/v1/inquiries?select=id,category,title,author,body,status,reply,created_at&order=created_at.desc&limit=50`;
    const legacyRes = await fetch(legacyUrl, {
      headers: getHeaders(),
      signal,
    });
    if (!legacyRes.ok) {
      throw new Error(`Supabase fetch failed (${legacyRes.status})`);
    }
    return legacyRes.json();
  }

  throw new Error(`Supabase fetch failed (${rpcRes.status})`);
}

export async function createInquiry({
  category,
  title,
  author,
  body,
  isSecret = false,
  password = null,
}) {
  if (!isSupabaseConfigured()) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }

  const rpcUrl = `${SUPABASE_URL}/rest/v1/rpc/create_inquiry`;
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({
      p_category: category,
      p_title: title.trim(),
      p_author: author.trim(),
      p_body: body.trim(),
      p_is_secret: Boolean(isSecret),
      p_password: isSecret ? password : null,
    }),
  });

  // 아직 새 SQL 미적용 시 일반 글만 기존 방식으로 fallback
  if (res.status === 404 && !isSecret) {
    const legacyRes = await fetch(`${SUPABASE_URL}/rest/v1/inquiries`, {
      method: 'POST',
      headers: getHeaders({ Prefer: 'return=representation' }),
      body: JSON.stringify({
        category,
        title: title.trim(),
        author: author.trim(),
        body: body.trim(),
        status: '접수됨',
        reply: null,
      }),
    });

    if (!legacyRes.ok) {
      let message = '문의 등록에 실패했습니다. 잠시 후 다시 시도해 주세요.';
      try {
        const errData = await legacyRes.json();
        if (errData?.message) message = errData.message;
      } catch {
        // ignore JSON parse errors
      }
      throw new Error(message);
    }

    const legacyRows = await legacyRes.json();
    return Array.isArray(legacyRows) ? legacyRows[0] : legacyRows;
  }

  if (!res.ok) {
    let message =
      res.status === 404
        ? '비밀글 기능을 사용하려면 Supabase SQL 업그레이드가 필요합니다.'
        : '문의 등록에 실패했습니다. 잠시 후 다시 시도해 주세요.';
    try {
      const errData = await res.json();
      if (errData?.message) message = errData.message;
    } catch {
      // ignore JSON parse errors
    }
    throw new Error(message);
  }

  const rows = await res.json();
  return Array.isArray(rows) ? rows[0] : rows;
}

export async function unlockSecretInquiry(id, password) {
  if (!isSupabaseConfigured()) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }

  const url = `${SUPABASE_URL}/rest/v1/rpc/unlock_secret_inquiry`;
  const res = await fetch(url, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({
      p_id: id,
      p_password: password,
    }),
  });

  if (!res.ok) {
    throw new Error('비밀글 확인 중 오류가 발생했습니다.');
  }

  const rows = await res.json();
  const row = Array.isArray(rows) ? rows[0] : rows;
  return row || null;
}
