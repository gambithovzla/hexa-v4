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
