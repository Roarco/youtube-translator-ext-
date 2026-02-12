/**
 * YouTube AI Translator - Content Script
 * Detecta subtítulos de YouTube, los traduce con IA y muestra un overlay
 */

(function () {
  'use strict';

  // ── Estado ──────────────────────────────────────────
  let config = {
    apiKey: '',
    targetLang: 'español',
    model: 'claude-sonnet-4-5-20250929',
    autoTranslate: true,
    showOriginal: false,
    dubbingEnabled: true,
    speechRate: 1.0,
    selectedVoice: '',
  };

  let isActive = false;
  let overlay = null;
  let translateBtn = null;
  let captionObserver = null;
  let translationCache = new Map();
  let lastCaptionText = '';
  let translationInProgress = false;
  let debounceTimer = null;

  // ── Estado de doblaje TTS ─────────────────────────
  let availableVoices = [];
  let currentUtterance = null;
  let isSpeaking = false;
  let videoElement = null;
  let videoWasMuted = false;

  // ── Inicialización ──────────────────────────────────
  async function init() {
    const stored = await chrome.storage.local.get([
      'apiKey', 'targetLang', 'model', 'autoTranslate', 'showOriginal',
      'dubbingEnabled', 'speechRate', 'selectedVoice'
    ]);

    if (stored.apiKey) {
      Object.assign(config, stored);
      isActive = config.autoTranslate;
    }

    initTTS();
    waitForPlayer();

    // Escuchar cambios de configuración desde el popup
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg.type === 'CONFIG_UPDATED') {
        const wasDubbingEnabled = config.dubbingEnabled;
        Object.assign(config, msg.config);
        isActive = config.autoTranslate;
        translationCache.clear();
        if (isActive) startObserving();
        updateButtonState();

        // Si se desactivó el doblaje, detenerlo
        if (wasDubbingEnabled && !config.dubbingEnabled) {
          stopDubbing();
        }
      }
    });
  }

  // ── Motor de doblaje TTS ───────────────────────────
  function initTTS() {
    if (!window.speechSynthesis) {
      console.warn('[YT AI Translator] Web Speech API no disponible');
      return;
    }

    function loadVoices() {
      availableVoices = speechSynthesis.getVoices().filter(v =>
        v.lang.startsWith('es')
      );
      if (availableVoices.length > 0) {
        console.log('[YT AI Translator] Voces españolas disponibles:', availableVoices.map(v => v.name));
      }
    }

    loadVoices();
    // Chrome carga voces de forma asíncrona
    speechSynthesis.onvoiceschanged = loadVoices;
  }

  function getSelectedVoice() {
    if (config.selectedVoice) {
      const voice = availableVoices.find(v => v.name === config.selectedVoice);
      if (voice) return voice;
    }
    // Fallback: primera voz española disponible
    return availableVoices[0] || null;
  }

  function speakTranslation(text) {
    if (!config.dubbingEnabled || !window.speechSynthesis) return;

    // Cancelar utterance actual
    speechSynthesis.cancel();

    const voice = getSelectedVoice();
    if (!voice) {
      console.warn('[YT AI Translator] No hay voces españolas disponibles');
      return;
    }

    // Silenciar video
    muteVideo();

    currentUtterance = new SpeechSynthesisUtterance(text);
    currentUtterance.voice = voice;
    currentUtterance.lang = voice.lang;
    currentUtterance.rate = config.speechRate;
    currentUtterance.pitch = 1.0;

    currentUtterance.onstart = () => {
      isSpeaking = true;
      updateDubbingIndicator(true);
    };

    currentUtterance.onend = () => {
      isSpeaking = false;
      currentUtterance = null;
      updateDubbingIndicator(false);
      // Mantener silenciado mientras doblaje está activo
    };

    currentUtterance.onerror = (e) => {
      if (e.error === 'canceled') return; // Cancelación normal
      console.error('[YT AI Translator] TTS error:', e.error);
      isSpeaking = false;
      currentUtterance = null;
      updateDubbingIndicator(false);
    };

    speechSynthesis.speak(currentUtterance);
  }

  function muteVideo() {
    if (!videoElement) {
      videoElement = document.querySelector('video.html5-main-video');
    }
    if (videoElement && !videoElement.muted) {
      videoWasMuted = false;
      videoElement.muted = true;
    }
  }

  function unmuteVideo() {
    if (videoElement && !videoWasMuted) {
      videoElement.muted = false;
    }
  }

  function stopDubbing() {
    if (window.speechSynthesis) {
      speechSynthesis.cancel();
    }
    isSpeaking = false;
    currentUtterance = null;
    unmuteVideo();
    updateDubbingIndicator(false);
  }

  function updateDubbingIndicator(speaking) {
    if (!overlay) return;
    if (speaking) {
      overlay.classList.add('dubbing-active');
    } else {
      overlay.classList.remove('dubbing-active');
    }
  }

  function setupVideoSync() {
    videoElement = document.querySelector('video.html5-main-video');
    if (!videoElement) return;

    videoElement.addEventListener('pause', () => {
      if (isSpeaking && window.speechSynthesis) {
        speechSynthesis.pause();
      }
    });

    videoElement.addEventListener('play', () => {
      if (window.speechSynthesis && speechSynthesis.paused) {
        speechSynthesis.resume();
      }
    });

    // Al cambiar de video (navegación SPA), detener doblaje
    videoElement.addEventListener('emptied', () => {
      stopDubbing();
    });
  }

  // ── Esperar a que el reproductor de YouTube cargue ──
  function waitForPlayer() {
    const check = setInterval(() => {
      const player = document.querySelector('#movie_player');
      if (player) {
        clearInterval(check);
        setupUI(player);
        if (isActive) startObserving();
      }
    }, 1000);
  }

  // ── Crear elementos UI ──────────────────────────────
  function setupUI(player) {
    // Crear overlay de subtítulos traducidos
    overlay = document.createElement('div');
    overlay.id = 'yt-ai-translator-overlay';
    overlay.classList.add('hidden');
    player.appendChild(overlay);

    // Configurar sincronización de video con TTS
    setupVideoSync();

    // Crear botón de control en los controles del reproductor
    injectControlButton();

    // Re-inyectar al navegar (YouTube es SPA)
    const observer = new MutationObserver(() => {
      if (!document.getElementById('yt-ai-translator-overlay')) {
        const p = document.querySelector('#movie_player');
        if (p) {
          p.appendChild(overlay);
          injectControlButton();
        }
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  function injectControlButton() {
    if (document.getElementById('yt-ai-translate-btn')) return;

    const rightControls = document.querySelector('.ytp-right-controls');
    if (!rightControls) return;

    translateBtn = document.createElement('button');
    translateBtn.id = 'yt-ai-translate-btn';
    translateBtn.title = 'YouTube AI Translator';
    translateBtn.innerHTML = `
      <span class="btn-icon">🌐</span>
      <span class="btn-label">AI</span>
    `;

    if (isActive) translateBtn.classList.add('active');

    translateBtn.addEventListener('click', () => {
      isActive = !isActive;
      updateButtonState();

      if (isActive) {
        startObserving();
      } else {
        stopObserving();
        stopDubbing();
        hideOverlay();
      }
    });

    rightControls.insertBefore(translateBtn, rightControls.firstChild);
  }

  function updateButtonState() {
    if (translateBtn) {
      translateBtn.classList.toggle('active', isActive);
    }
  }

  // ── Observar subtítulos de YouTube ──────────────────
  function startObserving() {
    stopObserving(); // limpiar observador anterior

    captionObserver = new MutationObserver(() => {
      if (!isActive) return;
      extractAndTranslate();
    });

    // Observar el contenedor de subtítulos de YouTube
    const captionWindow = document.querySelector('.ytp-caption-window-container');
    if (captionWindow) {
      captionObserver.observe(captionWindow, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    } else {
      // Si no existe aún, observar el player para detectar cuando aparezca
      const player = document.querySelector('#movie_player');
      if (player) {
        const tempObserver = new MutationObserver(() => {
          const cw = document.querySelector('.ytp-caption-window-container');
          if (cw) {
            tempObserver.disconnect();
            captionObserver.observe(cw, {
              childList: true,
              subtree: true,
              characterData: true,
            });
          }
        });
        tempObserver.observe(player, { childList: true, subtree: true });
      }
    }
  }

  function stopObserving() {
    if (captionObserver) {
      captionObserver.disconnect();
      captionObserver = null;
    }
  }

  // ── Extraer texto de subtítulos y traducir ──────────
  function extractAndTranslate() {
    const segments = document.querySelectorAll('.ytp-caption-segment');
    if (!segments.length) {
      hideOverlay();
      return;
    }

    const captionText = Array.from(segments)
      .map(s => s.textContent.trim())
      .join(' ')
      .trim();

    if (!captionText || captionText === lastCaptionText) return;
    lastCaptionText = captionText;

    // Verificar caché
    if (translationCache.has(captionText)) {
      showTranslation(translationCache.get(captionText), captionText);
      return;
    }

    // Debounce para evitar llamadas excesivas
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      translateText(captionText);
    }, 300);
  }

  // ── Traducir texto usando la API ────────────────────
  async function translateText(text) {
    if (!config.apiKey) {
      showError('Configura tu API Key en la extensión');
      return;
    }

    if (translationInProgress) return;
    translationInProgress = true;

    showLoading();

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'TRANSLATE',
        text: text,
        targetLang: config.targetLang,
        model: config.model,
        apiKey: config.apiKey,
      });

      if (response.error) {
        showError(response.error);
      } else if (response.translation) {
        translationCache.set(text, response.translation);

        // Limitar tamaño del caché
        if (translationCache.size > 500) {
          const firstKey = translationCache.keys().next().value;
          translationCache.delete(firstKey);
        }

        // Verificar que el texto aún es relevante
        if (text === lastCaptionText) {
          showTranslation(response.translation, text);
        }
      }
    } catch (err) {
      console.error('[YT AI Translator]', err);
      showError('Error de conexión');
    } finally {
      translationInProgress = false;
    }
  }

  // ── Mostrar/ocultar overlay ─────────────────────────
  function showTranslation(translated, original) {
    if (!overlay) return;

    let html = '';
    if (config.dubbingEnabled) {
      html += `<span class="yt-ai-dubbing-icon"></span>`;
    }
    html += `<span class="yt-ai-sub-translated">${escapeHtml(translated)}`;
    if (config.showOriginal) {
      html += `<span class="yt-ai-sub-original">${escapeHtml(original)}</span>`;
    }
    html += `</span>`;

    overlay.innerHTML = html;
    overlay.classList.remove('hidden');

    // Reproducir traducción como audio
    speakTranslation(translated);
  }

  function showLoading() {
    if (!overlay) return;
    overlay.innerHTML = `
      <span class="yt-ai-loading">
        <span class="spinner"></span>
        Traduciendo...
      </span>
    `;
    overlay.classList.remove('hidden');
  }

  function showError(message) {
    if (!overlay) return;
    overlay.innerHTML = `<span class="yt-ai-error">⚠ ${escapeHtml(message)}</span>`;
    overlay.classList.remove('hidden');
    setTimeout(hideOverlay, 3000);
  }

  function hideOverlay() {
    if (overlay) {
      overlay.classList.add('hidden');
      setTimeout(() => {
        if (overlay.classList.contains('hidden')) {
          overlay.innerHTML = '';
        }
      }, 300);
    }
  }

  // ── Utilidades ──────────────────────────────────────
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // ── Arrancar ────────────────────────────────────────
  init();
})();
