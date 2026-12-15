# Sistema de Calificaciones Multigrado - Escuela García Hurtado de Mendoza

## Cómo publicarlo en Internet (Gratis y con Base de Datos Permanente)

Para que los profesores entren desde cualquier celular o computador y **no se borren los datos**, sigue estos 2 pasos:

### Paso 1: Crear una Base de Datos PostgreSQL gratuita (en Neon.tech o Supabase.com)
1. Crea una cuenta gratuita en [Neon.tech](https://neon.tech) o [Supabase.com](https://supabase.com).
2. Crea un proyecto nuevo y copia la **URL de conexión PostgreSQL** (empieza con `postgresql://...`).

### Paso 2: Subir la aplicación a Render.com (Gratis)
1. Sube esta carpeta a un repositorio en **GitHub**.
2. Entra a [Render.com](https://render.com), haz clic en **New + -> Web Service** y conecta tu repositorio.
3. Configura los comandos:
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn app:app`
4. En la pestaña **Environment** (Variables de entorno) agrega:
   - `DATABASE_URL` = *(pega aquí la URL de PostgreSQL de Neon o Supabase)*
   - `SECRET_KEY` = *(escribe cualquier clave secreta larga, ej: `ghm_osorno_2026_seguro`)*
5. Haz clic en **Deploy Web Service**. Render te entregará un enlace público `https://tu-escuela.onrender.com` para compartir con todos los profesores.
esto es una prueba
