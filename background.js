/**
 * YouTube AI Translator - Background Service Worker
 * Maneja las llamadas a la API de Anthropic para traducción
 */

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'TRANSLATE') {
    handleTranslation(message)
      .then(sendResponse)
      .catch(err => sendResponse({ error: err.message }));
    return true; // Mantener canal abierto para respuesta async
  }
});

async function handleTranslation({ text, targetLang, model, apiKey }) {
  if (!apiKey) {
    return { error: 'API Key no configurada' };
  }

  if (!text || text.trim().length === 0) {
    return { error: 'Texto vacío' };
  }

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: model,
        max_tokens: 300,
        messages: [
          {
            role: 'user',
            content: `Translate the following subtitle text to ${targetLang}. Rules:
- Return ONLY the translated text, nothing else.
- Keep it natural and conversational.
- Preserve the original meaning and tone.
- Do not add quotes, labels, or explanations.
- If the text is already in ${targetLang}, return it as-is.

Text: ${text}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const errMsg = errData?.error?.message || `Error API: ${response.status}`;
      
      if (response.status === 401) {
        return { error: 'API Key inválida. Verifica tu clave.' };
      }
      if (response.status === 429) {
        return { error: 'Límite de solicitudes alcanzado. Espera un momento.' };
      }
      if (response.status === 529) {
        return { error: 'API sobrecargada. Intenta en unos segundos.' };
      }

      return { error: errMsg };
    }

    const data = await response.json();

    const translation = data.content
      ?.filter(block => block.type === 'text')
      .map(block => block.text)
      .join('')
      .trim();

    if (!translation) {
      return { error: 'Respuesta vacía del modelo' };
    }

    return { translation };
  } catch (err) {
    console.error('[YT AI Translator] API Error:', err);

    if (err.message?.includes('Failed to fetch')) {
      return { error: 'Sin conexión. Verifica tu internet.' };
    }

    return { error: `Error: ${err.message}` };
  }
}
