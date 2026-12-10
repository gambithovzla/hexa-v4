# HEXA Estudio · El Veredicto

El estudio se abre desde **Estudio de grabación** en el menú de administración o en
`/admin/estudio`. Verifica la sesión y el rol con el backend existente. Es una herramienta
de producción, no una nueva sección pública ni un servicio de publicación.

1. Elegir una previa o un pospartido de archivo (NFL, fútbol o MLB), o **Tema libre**.
2. Editar los cuatro bloques y grabar con cámara y teleprompter, o importar un video local.
3. Dar indicaciones de edición, adjuntar fotos propias o autorizadas y volver a montar
   la misma toma antes de descargar.
4. Descargar video vertical y portada. El usuario decide qué subir a sus redes.

El presentador ocupa todo el ancho. La franja inferior muestra el marcador y una
idea, y se sostiene al cortar a una lámina o foto. El guion no aparece en el
video. En cámara se registra cuándo el usuario pasa de bloque; para una toma
importada el editor estima la posición de cada bloque por el número de palabras,
sin adivinar qué dice la voz. La voz de la toma original continúa durante los cortes.
La animación se limita al acento de las láminas; no se modifica ni se genera
la imagen del presentador.

La cámara, el micrófono, las fotos y el procesamiento viven en la pestaña. No
hay almacenamiento ni subida, y al salir del estudio se libera la toma. Los
guiones deportivos son archivos históricos con fuentes; no usan la cartelera
en vivo ni una conexión al Panteón.

## Verificación

- `npm ci --prefix client`, `npm run build --prefix client`.
- `node --test client/src/features/video-studio/verdict.test.js`.
- En Chrome para Android o Safari para iOS, abrir la app en HTTPS, entrar como
  administrador, grabar 25–35 segundos, avanzar de bloque y comprobar que la voz
  sigue al cortar a la lámina. Pedir «más cámara, sin animación» y volver a montar.
  Descargar, abrir el archivo en el teléfono y comprobar el formato. Se intenta
  MP4 H.264/AAC, luego WebM o el formato admitido por el navegador. No publicar
  un archivo sin revisarlo primero. Las zonas de lectura se deben probar con
  la interfaz de cada red superpuesta.
- Sin sesión, como usuario no administrador o si falla la verificación del rol,
  la ruta no debe mostrar controles de grabación.

## Guiones de IA desde tu laptop

**Generar guion** funciona en Tema libre, Previa y Pospartido. Entradas: tema,
modelo, duración y contexto opcional. Salidas: título, cuatro bloques de
teleprompter, texto de portada, caption, etiquetas y datos que requieren revisión.
Con una ficha de archivo, la previa solo incluye el contexto de previa. No hay
búsqueda de fuentes, publicación automática ni reemplazo silencioso del modelo.

El selector respeta lo que el puente detecta en las sesiones locales de
ChatGPT/Codex, Claude Code o Google Antigravity. Claude Opus y Sonnet se fijan
a 5.5, y Google usa el modelo exacto seleccionado. La disponibilidad de Neon
depende del plan. No se pasa ninguna clave de API al proveedor y se desactiva el
excedente de Google en esta ejecución. Los propios proveedores aplican sus
límites y configuración de cuenta.

### Activación privada

1. Confirmar que se quiere habilitar la generación para la cuenta editorial.
   En el backend, configurar `HEXA_STUDIO_OWNER_ID` con el ID del usuario
   administrador autorizado y `HEXA_STUDIO_BRIDGE_KEY` con 32 bytes aleatorios
   codificados como 64 hexadecimales. Es una credencial propia del puente, no una
   clave de IA. Guardarla solo como secreto del backend y en la laptop; no en
   GitHub, el cliente, el navegador ni mensajes.
2. En la laptop, en la copia del repositorio, ejecutar
   `node scripts/ops/hexa-studio-bridge.mjs --check`. No envía ningún prompt.
   Si Antigravity no tiene sesión, conectar ahí la cuenta de Google y verificar
   los modelos del plan con su comando `agy models`.
3. Por un mecanismo local seguro pasar la misma clave como
   `HEXA_STUDIO_BRIDGE_KEY` y la URL base HTTPS del **backend** como
   `HEXA_STUDIO_ENDPOINT`. Ejecutar `node scripts/ops/hexa-studio-bridge.mjs`.
   El puente no abre un puerto, no necesita Tailscale y consulta la cola hacia
   afuera por HTTPS. No requiere Node modules extra. El selector se habilita
   después de detectar las sesiones; dejar la consola abierta durante la prueba.
4. Desde la cuenta autorizada: probar un Tema libre, cambiar de modelo, y
   comprobar que el guion se carga en la primera toma y el caption se copia.
   Si la laptop está apagada o pierde la sesión, la edición manual sigue
   funcionando y el generador no deriva la tarea a una API de pago.

`HEXA_STUDIO_MODELS` permite restringir los modelos que se anuncian en esa
laptop (lista de IDs: `chatgpt,claude-opus,claude-sonnet,gemini-neon,gemini-carbon,gemini-hydrogen`).
Si Windows no encuentra una CLI, `HEXA_STUDIO_CODEX_BIN`, `HEXA_STUDIO_CLAUDE_BIN`
y `HEXA_STUDIO_GOOGLE_BIN` aceptan la ruta absoluta al ejecutable oficial.
La cola acepta un guion en curso por cuenta editorial y hasta 20 solicitudes por
hora, borra el tema original cuando el trabajo termina y deja consultar el
resultado hasta 24 horas. Las solicitudes vencidas no se reenvían automáticamente.
Los borradores de IA no reemplazan una toma ya grabada. Las imágenes, cámara y
audio siguen locales y no se envían con el tema.

Para producción también se acepta `HEXA_STUDIO_OWNER_EMAIL` en lugar de `HEXA_STUDIO_OWNER_ID`. El backend verifica que ese correo corresponde a una única cuenta de HEXA con correo confirmado y rol de administrador; no permite acceso a otros administradores.
