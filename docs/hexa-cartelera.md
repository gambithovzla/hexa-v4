# Cartelera HEXA

Desde el menú **Principal → Cartelera** de HEXA (también en el menú móvil), o en `/cartelera/`. La cartelera es una página del mismo origen que la aplicación y conserva la interfaz de la vista previa. No modifica Pizarra, En vivo ni las herramientas existentes.

## Datos y límites

- Los scoreboards de ESPN alimentan las ligas de fútbol seleccionadas, NBA, NFL y NHL. MLB Stats API aporta MLB y LVBP. No hay claves, cuentas de apuestas, proveedores pagos ni scraping de Flashscore.
- Las cuotas son referencias publicadas por el proveedor que figura en la ficha; no garantizan cobertura ni una cotización ejecutable en Bet365 Perú. El análisis inicial describe el partido y el mercado: no llama al Oracle privado de HEXA ni genera pronósticos.
- La cobertura de fechas, mercados y estadísticas depende de cada fuente. Carreras y props sin proveedor verificado se muestran explícitamente como no disponibles. Nunca se presentan ejemplos ficticios como datos reales. La captura inicial de respaldo tiene fecha y hora visibles.
- Las consultas se hacen directamente a los feeds públicos. Su disponibilidad y límites pueden cambiar. Antes de comercializar o distribuir los datos, validar sus derechos de uso, cobertura y garantías de disponibilidad (SLA).
- En Vercel, las rutas de Cartelera preceden al fallback de la SPA. El service worker precachea sus archivos, pero excluye la URL de Cartelera de su navegación de fallback hacia la raíz. Los datos frescos siguen dependiendo de la red.

## Posible fuente futura de props

El plan [Amateur de SportsGameOdds](https://sportsgameodds.com/player-props-odds-api) anuncia props, 2.500 objetos por mes y una frecuencia de actualización de 10 minutos. Alternativamente, HEXA ya cuenta con adaptadores de [The Odds API](https://the-odds-api.com/sports-odds-data/betting-markets.html); su cobertura y cuota dependen de mercados y ligas. Ninguna se activó para esta cartelera. Si se incorpora una, consultar solo por encuentro, limitar el uso y guardar la clave exclusivamente en el backend. Una respuesta de hace 10 minutos no se debe presentar como una cuota en directo.

## Comprobación local

```sh
cd client
npm ci
npm run build
npm run preview -- --host 127.0.0.1
```

Abrir `/cartelera/`, comprobar que carga los recursos bajo `/cartelera/`, cambiar fecha o filtro y volver a HEXA Oracle. No se necesitan archivos `.env` para la cartelera.
