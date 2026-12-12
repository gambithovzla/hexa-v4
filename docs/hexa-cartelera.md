# Cartelera HEXA

Desde el menú **Principal → Cartelera** de HEXA (también en el menú móvil), o en `/cartelera/`. La cartelera es una página del mismo origen que la aplicación y conserva la interfaz de la vista previa. No modifica Pizarra, En vivo ni las herramientas existentes.

## Datos y límites

- Los scoreboards de ESPN alimentan las ligas de fútbol seleccionadas, NBA, NFL y NHL. MLB Stats API aporta MLB y LVBP. Los marcadores y las cuotas base no requieren claves. No hay cuentas de apuestas ni scraping de Flashscore.
- Las cuotas son referencias publicadas por el proveedor que figura en la ficha; no garantizan cobertura ni una cotización ejecutable en Bet365 Perú. El análisis inicial describe el partido y el mercado: no llama al Oracle privado de HEXA ni genera pronósticos.
- La cobertura de fechas, mercados y estadísticas depende de cada fuente. Carreras y props sin proveedor verificado se muestran explícitamente como no disponibles. Nunca se presentan ejemplos ficticios como datos reales. La captura inicial de respaldo tiene fecha y hora visibles.
- Las consultas se hacen directamente a los feeds públicos. Su disponibilidad y límites pueden cambiar. Antes de comercializar o distribuir los datos, validar sus derechos de uso, cobertura y garantías de disponibilidad (SLA).
- En Vercel, las rutas de Cartelera preceden al fallback de la SPA. El service worker precachea sus archivos, pero excluye la URL de Cartelera de su navegación de fallback hacia la raíz. Los datos frescos siguen dependiendo de la red.

## Jugadores y props

- **Jugadores**: ficha de fútbol a demanda con información de ESPN cuando se publica. No requiere sesión ni clave. Un guion (—) indica que la estadística no está publicada; cero es una observación real de la fuente.
- **Props**: ruta de solo lectura GET /api/cartelera/props, con el token ya existente de HEXA y rol administrador. El cliente usa el VITE_API_URL existente; no se incrusta ningún token ni clave en el HTML ni se envía a los proveedores públicos. Una API no desplegada, sesión vencida, acceso denegado, falta de datos, cuotas agotadas o flag apagado aparecen por separado.
- **Cobertura inicial**: EPL y LaLiga (remates a puerta y anotador), NFL (yardas de pase y touchdown), NBA (puntos y asistencias), NHL (tiros a portería y anotador) y MLB (hits y ponches). No se inventan props para LVBP, carreras o ligas sin cobertura. Los lados se agrupan solo cuando pertenecen a la misma casa, jugador, mercado y línea; «Sí» puede aparecer solo cuando el proveedor no cotiza «No». El precio del prop es una referencia de la casa nombrada, no una apuesta ejecutable, y se distingue la publicación de la lectura.
- **Habilitación**: el backend debe estar desplegado con CARTELERA_PROPS_ENABLED=true y usar la ODDS_API_KEY existente; no se exige otra cuenta ni se activa el respaldo. El flag es **false** por defecto. Sin estos requisitos no se prueba la cuota en producción y el panel muestra el estado real. No depende de activar o cambiar los flags de los tableros /props/board.
- **Presupuesto**: se consulta únicamente al abrir o actualizar la pestaña, cotejando el evento con calendario oficial, equipos y hora. No hay polling de props. Se comparten las respuestas en caché por partido (1 minuto en juego, 3 minutos prepartido) y el valor inicial de CARTELERA_PROPS_DAILY_LOOKUPS es 6 consultas nuevas por proceso y día de Lima: máximo dos mercados en una región por consulta. Reinicios o múltiples instancias no comparten el contador; la cuota de proveedor sigue siendo el límite global. El marcador general conserva su refresh independiente.

## Alternativa futura de datos

El plan [Amateur de SportsGameOdds](https://sportsgameodds.com/player-props-odds-api) anuncia props, 2.500 objetos por mes y una frecuencia de actualización de 10 minutos. Alternativamente, HEXA ya cuenta con adaptadores de [The Odds API](https://the-odds-api.com/sports-odds-data/betting-markets.html); su cobertura y cuota dependen de mercados y ligas. SportsGameOdds no se agregó; el nuevo endpoint de props reutiliza solo The Odds API, previa habilitación del backend. Una respuesta de hace 10 minutos no se debe presentar como una cuota en directo.

## Comprobación local

```sh
cd client
npm ci
npm run build
npm run preview -- --host 127.0.0.1
```

Abrir `/cartelera/`, comprobar que carga los recursos bajo `/cartelera/`, cambiar fecha o filtro y volver a HEXA Oracle. No se necesitan archivos `.env` para la cartelera.

Pruebas de parsing, acceso inactivo, caché y control de cuota con datos sintéticos: ejecutar node --test server/services/__tests__/cartelera-props.test.js desde la raíz.

## Incidencias de fútbol

Resumen muestra goles, penales convertidos, goles en propia puerta y tarjetas publicados en el detalle del partido de ESPN. Se consulta al abrir el partido y durante la actualización de la jornada si la ficha sigue visible. No consume saldo de The Odds API ni requiere el interruptor de props. Si no hay datos del proveedor se indica; no se deduce un goleador a partir del marcador.
