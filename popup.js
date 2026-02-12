document.addEventListener('DOMContentLoaded', async () => {
  const apiKeyInput = document.getElementById('apiKey');
  const targetLangSelect = document.getElementById('targetLang');
  const modelSelect = document.getElementById('model');
  const autoTranslateToggle = document.getElementById('autoTranslate');
  const showOriginalToggle = document.getElementById('showOriginal');
  const dubbingEnabledToggle = document.getElementById('dubbingEnabled');
  const speechRateSlider = document.getElementById('speechRate');
  const speechRateValue = document.getElementById('speechRateValue');
  const selectedVoiceSelect = document.getElementById('selectedVoice');
  const saveBtn = document.getElementById('saveBtn');
  const toggleKeyBtn = document.getElementById('toggleKey');
  const statusBadge = document.getElementById('statusBadge');
  const statusText = document.getElementById('statusText');
  const toast = document.getElementById('toast');

  // Cargar voces españolas disponibles
  function loadVoices() {
    if (!window.speechSynthesis) return;

    const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('es'));
    selectedVoiceSelect.innerHTML = '<option value="">Predeterminada del sistema</option>';
    voices.forEach(voice => {
      const option = document.createElement('option');
      option.value = voice.name;
      option.textContent = `${voice.name} (${voice.lang})`;
      selectedVoiceSelect.appendChild(option);
    });

    // Restaurar voz seleccionada si existe
    if (stored.selectedVoice) {
      selectedVoiceSelect.value = stored.selectedVoice;
    }
  }

  // Cargar configuración guardada
  const stored = await chrome.storage.local.get([
    'apiKey', 'targetLang', 'model', 'autoTranslate', 'showOriginal',
    'dubbingEnabled', 'speechRate', 'selectedVoice'
  ]);

  if (stored.apiKey) {
    apiKeyInput.value = stored.apiKey;
    statusBadge.className = 'status-badge active';
    statusText.textContent = 'Configurado y activo';
  }
  if (stored.targetLang) targetLangSelect.value = stored.targetLang;
  if (stored.model) modelSelect.value = stored.model;
  if (stored.autoTranslate !== undefined) autoTranslateToggle.checked = stored.autoTranslate;
  if (stored.showOriginal !== undefined) showOriginalToggle.checked = stored.showOriginal;
  if (stored.dubbingEnabled !== undefined) dubbingEnabledToggle.checked = stored.dubbingEnabled;
  if (stored.speechRate !== undefined) {
    speechRateSlider.value = stored.speechRate;
    speechRateValue.textContent = stored.speechRate + 'x';
  }

  // Cargar voces (puede ser asíncrono en Chrome)
  loadVoices();
  if (window.speechSynthesis) {
    speechSynthesis.onvoiceschanged = loadVoices;
  }

  // Actualizar label del slider en tiempo real
  speechRateSlider.addEventListener('input', () => {
    speechRateValue.textContent = parseFloat(speechRateSlider.value).toFixed(1) + 'x';
  });

  // Toggle visibilidad de la API key
  toggleKeyBtn.addEventListener('click', () => {
    const isPassword = apiKeyInput.type === 'password';
    apiKeyInput.type = isPassword ? 'text' : 'password';
    toggleKeyBtn.textContent = isPassword ? '🔒' : '👁';
  });

  // Guardar configuración
  saveBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    const targetLang = targetLangSelect.value;
    const model = modelSelect.value;
    const autoTranslate = autoTranslateToggle.checked;
    const showOriginal = showOriginalToggle.checked;
    const dubbingEnabled = dubbingEnabledToggle.checked;
    const speechRate = parseFloat(speechRateSlider.value);
    const selectedVoice = selectedVoiceSelect.value;

    if (!apiKey) {
      apiKeyInput.focus();
      apiKeyInput.style.borderColor = '#f87171';
      setTimeout(() => apiKeyInput.style.borderColor = '', 2000);
      return;
    }

    await chrome.storage.local.set({
      apiKey,
      targetLang,
      model,
      autoTranslate,
      showOriginal,
      dubbingEnabled,
      speechRate,
      selectedVoice
    });

    statusBadge.className = 'status-badge active';
    statusText.textContent = 'Configurado y activo';

    // Notificar al content script
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url?.includes('youtube.com')) {
      chrome.tabs.sendMessage(tab.id, {
        type: 'CONFIG_UPDATED',
        config: { apiKey, targetLang, model, autoTranslate, showOriginal, dubbingEnabled, speechRate, selectedVoice }
      });
    }

    // Mostrar toast
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2500);
  });
});
