# PremCast PL — Sistema Personal de Predicciones de la Premier League

Aplicación web personal de **administrador único** diseñada para predecir partidos de la Premier League junto a un **Asistente Estadístico Poisson** (xG, probabilidades 1X2, BTTS, Over 2.5, Top 3 marcadores exactos y recomendación de *Banker x2*), desplegada en **Vercel** con **Neon PostgreSQL Serverless**.

## Características Principales
- **Rol único `ADMIN`**: Acceso privado mediante correo/contraseña (`bcryptjs` + cookie `HttpOnly` firmada y respaldada en tabla `sessions`, sin auto-registro público).
- **Asistente Estadístico Poisson**: Modela goles esperados (`xG`) a partir de fuerza ofensiva/defensiva, ventaja de localía, racha de últimos 5 partidos y ajuste táctico en derbis ingleses.
- **Motor de Puntuación Determinista e Idempotente**:
  - Marcador exacto: **5 pts**
  - Resultado + diferencia de goles: **3 pts**
  - Solo resultado 1X2: **2 pts**
  - Bono en Derbi: **+2 pts**
  - Comodín **Banker x2**: 1 por *Gameweek* (duplica puntos del partido)
  - Recálculos dentro de transacciones SQL atómicas con tabla de auditoría `score_audit_logs`.
- **Anti-Trampa UTC & Calendario Inglés**: Cierre automático según `kickoff_at` en UTC del servidor, soporte para partidos aplazados (*BGW*) y jornadas dobles (*DGW*), y cuenta regresiva convertida a hora local.
- **Tabla Oficial PL, Duelo vs Modelo y Temporada**: Posiciones de los 20 clubes, evolución GW a GW comparando **Tus Puntos vs Modelo Poisson**, insignias por rachas y predicciones de temporada (*Campeón, Top 4, Descenso y Bota de Oro*).
- **UX Temática Premier League**: Diseño *broadcast* púrpura/menta/cian, modo **Oscuro / Claro**, soporte completo **Español / Inglés**, escudos SVG locales y diseño 100% *Mobile-First*.

## Variables de Entorno
Copia `.env.example` a `.env.local` y configura:
- `DATABASE_URL` (Neon pooling URL)
- `DIRECT_URL` (Neon direct URL para migraciones)
- `SESSION_SECRET` (clave aleatoria hex de 64 chars)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_DISPLAY_NAME`

## Comandos
```bash
npm install
npm run db:push      # Aplica el esquema en Neon/PostgreSQL
npm run db:seed      # Crea el administrador único, 20 clubes y jornadas
npm run dev          # Inicia desarrollo local
npm run type-check   # Verificación TypeScript estricta
npm run test         # Pruebas unitarias (Vitest)
npm run build        # Build de producción
```

## Seguridad (OWASP Top 10)
- Consultas 100% parametrizadas con **Drizzle ORM**.
- Validación estricta con **Zod** (rechazo de goles negativos, decimales o fuera de rango).
- Sanitización de entradas de texto y notas tácticas.
- Cabeceras endurecidas (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `HSTS`, `Permissions-Policy`).
- Rate limiting en login y guardado de predicciones.
