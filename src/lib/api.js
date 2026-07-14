const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

async function request(path, { token, ...options } = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = Array.isArray(data?.detail)
      ? data.detail.map((d) => d.msg).join(', ')
      : data?.detail || 'Request failed';
    const error = new Error(message);
    error.status = res.status;
    throw error;
  }
  return data;
}

export const api = {
  signup: (email, password, displayName) =>
    request('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, display_name: displayName }),
    }),
  login: (email, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  googleAuth: (idToken) =>
    request('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ id_token: idToken }),
    }),
  me: (token) => request('/auth/me', { token }),
  listChats: (token) => request('/chats', { token }),
  createChat: (token, title) =>
    request('/chats', { method: 'POST', token, body: JSON.stringify({ title }) }),
  deleteChat: async (token, chatId) => {
    try {
      return await request(`/chats/${chatId}`, { method: 'DELETE', token });
    } catch (error) {
      // 404 = the chat is already gone, which is exactly what delete wants.
      // Treat it as success so the UI doesn't resurrect the deleted row.
      if (error.status === 404) return null;
      throw error;
    }
  },
  listMessages: (token, chatId) => request(`/chats/${chatId}/messages`, { token }),

  // Posts a message and consumes the Server-Sent Events reply stream.
  // Calls onDelta(text) for each streamed chunk and onDone({message_id}) at the end.
  sendMessageStream: async (token, chatId, content, { onDelta, onDone } = {}) => {
    const res = await fetch(`${API_URL}/chats/${chatId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ content }),
    });
    if (!res.ok || !res.body) throw new Error('Failed to send message');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop() ?? ''; // keep any partial event for the next chunk
      for (const evt of events) {
        const line = evt.trim();
        if (!line.startsWith('data:')) continue;
        let payload;
        try {
          payload = JSON.parse(line.slice(5).trim());
        } catch {
          continue;
        }
        if (payload.delta) onDelta?.(payload.delta);
        if (payload.done) onDone?.(payload);
      }
    }
  },
};
