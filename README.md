# 🌐 YouTube AI Translator - Extensión para Chrome

Traduce subtítulos de YouTube en tiempo real usando inteligencia artificial (Claude de Anthropic).

## 📋 Requisitos

- Google Chrome (versión 88+)
- Una API Key de Anthropic → [Obtener aquí](https://console.anthropic.com/)
- Que el video de YouTube tenga subtítulos activados (CC)

## 🚀 Instalación

1. **Descarga y descomprime** la carpeta de la extensión.

2. **Abre Chrome** y ve a `chrome://extensions/`

3. **Activa el "Modo de desarrollador"** (esquina superior derecha).

4. **Haz clic en "Cargar extensión sin empaquetar"** (Load unpacked).

5. **Selecciona la carpeta** `youtube-translator-ext`.

6. La extensión aparecerá en la barra de herramientas de Chrome.

## ⚙️ Configuración

1. Haz clic en el ícono de la extensión (🔴 en la barra de Chrome).
2. Ingresa tu **API Key de Anthropic**.
3. Selecciona el **idioma de destino**.
4. Elige el **modelo de IA** (Sonnet 4.5 recomendado, Haiku 4.5 más rápido y económico).
5. Haz clic en **"Guardar Configuración"**.

## 🎬 Uso

1. Ve a cualquier video de YouTube.
2. **Activa los subtítulos** (botón CC del reproductor).
3. La extensión detectará automáticamente los subtítulos y mostrará la traducción.
4. Usa el botón **🌐 AI** en los controles del reproductor para activar/desactivar.

## 🔧 Opciones

| Opción | Descripción |
|--------|-------------|
| Traducción automática | Traduce al detectar subtítulos sin intervención |
| Mostrar original | Muestra el texto original debajo de la traducción |
| Modelo de IA | Sonnet (mejor calidad) o Haiku (más rápido) |

## 💡 Consejos

- **Haiku 4.5** es más rápido y económico, ideal para uso frecuente.
- **Sonnet 4.5** da traducciones más naturales y precisas.
- Las traducciones se guardan en caché durante la sesión para evitar llamadas repetidas.
- Si no aparece la traducción, verifica que los subtítulos (CC) estén activados en YouTube.

## 📁 Estructura del Proyecto

```
youtube-translator-ext/
├── manifest.json      → Configuración de la extensión
├── popup.html         → Interfaz de configuración
├── popup.js           → Lógica del popup
├── content.js         → Script que se inyecta en YouTube
├── overlay.css        → Estilos del overlay de subtítulos
├── background.js      → Service worker para llamadas a la API
├── icons/             → Íconos de la extensión
└── README.md          → Este archivo
```

## ⚠️ Notas

- La extensión usa la API de Anthropic, lo que tiene un costo por uso. Consulta los [precios](https://www.anthropic.com/pricing).
- Tu API Key se almacena localmente en tu navegador y nunca se comparte.
- Los subtítulos deben estar activados en el video para que la extensión funcione.
- No funciona con videos que no tengan subtítulos disponibles.
