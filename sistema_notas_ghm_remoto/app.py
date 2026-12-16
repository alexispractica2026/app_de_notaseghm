import json
import os
import random
import sqlite3
import urllib.request
import urllib.error
from datetime import datetime, timedelta, timezone
from functools import wraps
from flask import Flask, render_template, request, jsonify, session, redirect, url_for, g, Response
from werkzeug.security import generate_password_hash, check_password_hash

# Soporte para PostgreSQL en la nube (Supabase / DigitalOcean / Render) con psycopg3
DATABASE_URL = os.environ.get('DATABASE_URL', '').strip()
if DATABASE_URL.startswith('postgres://'):
    DATABASE_URL = DATABASE_URL.replace('postgres://', 'postgresql://', 1)

USE_POSTGRES = bool(DATABASE_URL)
if USE_POSTGRES:
    import psycopg
    from psycopg.rows import dict_row

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'ghm_osorno_clave_secreta_multigrado_2026')

# Blindaje de seguridad para cookies de sesión y expiración automática
app.config['SESSION_COOKIE_HTTPONLY'] = True
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
app.config['SESSION_COOKIE_SECURE'] = USE_POSTGRES
app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(hours=8)

SQLITE_PATH = os.environ.get('SQLITE_PATH', 'escuela_ghm.db')

# Credenciales exclusivas de Administrador
ADMIN_EMAIL = os.environ.get('ADMIN_EMAIL', 'adminpagina.eghm26@daemosorno.cl').strip().lower()
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'ADMINEGHM')

# Configuración API de correo HTTPS (Brevo)
BREVO_API_KEY = os.environ.get('BREVO_API_KEY', '').strip()
MAIL_USER = os.environ.get('MAIL_USER', '').strip()

SUBJECT_NAMES = {
    'lenguaje': 'Lenguaje y Comunicación',
    'matematica': 'Matemática',
    'historia': 'Historia, Geografía y Cs. Sociales',
    'ciencias': 'Ciencias Naturales',
    'ingles': 'Inglés',
    'mapuzugun': 'Lengua y Cultura Indígena',
    'artes': 'Artes Visuales',
    'musica': 'Música',
    'edfisica': 'Educación Física y Salud',
    'tecnologia': 'Tecnología',
    'religion': 'Religión',
    'orientacion': 'Orientación'
}

GRADE_NAMES = {
    '1B': '1° Año Básico',
    '2B': '2° Año Básico',
    '3B': '3° Año Básico',
    '4B': '4° Año Básico',
    '5B': '5° Año Básico',
    '6B': '6° Año Básico',
    '7B': '7° Año Básico',
    '8B': '8° Año Básico'
}

DEFAULT_STATE = {
    'students': [],
    'grades': {},
    'currentSubject': 'lenguaje',
    'currentGrade': '1B'
}


def now_chile():
    return datetime.now(timezone(timedelta(hours=-3))).replace(tzinfo=None)


def get_db():
    db = getattr(g, '_database', None)
    if db is None:
        if USE_POSTGRES:
            db = g._database = psycopg.connect(DATABASE_URL, row_factory=dict_row)
        else:
            db = g._database = sqlite3.connect(SQLITE_PATH)
            db.row_factory = sqlite3.Row
    return db


@app.teardown_appcontext
def close_connection(exception):
    db = getattr(g, '_database', None)
    if db is not None:
        db.close()


def init_db():
    with app.app_context():
        db = get_db()
        cur = db.cursor()
        if USE_POSTGRES:
            cur.execute('''
                CREATE TABLE IF NOT EXISTS teachers (
                    id SERIAL PRIMARY KEY,
                    full_name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL,
                    state_json TEXT NOT NULL,
                    assigned_subjects TEXT DEFAULT '["ALL"]',
                    reset_code TEXT,
                    reset_expires TIMESTAMP,
                    must_change_password BOOLEAN DEFAULT FALSE,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            cur.execute('ALTER TABLE teachers ADD COLUMN IF NOT EXISTS reset_code TEXT')
            cur.execute('ALTER TABLE teachers ADD COLUMN IF NOT EXISTS reset_expires TIMESTAMP')
            cur.execute('ALTER TABLE teachers ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN DEFAULT FALSE')
            cur.execute('''ALTER TABLE teachers ADD COLUMN IF NOT EXISTS assigned_subjects TEXT DEFAULT '["ALL"]' ''')
            cur.execute('''
                CREATE TABLE IF NOT EXISTS school_shared_state (
                    id INTEGER PRIMARY KEY,
                    state_json TEXT NOT NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            cur.execute('''
                CREATE TABLE IF NOT EXISTS audit_logs (
                    id SERIAL PRIMARY KEY,
                    teacher_id INTEGER,
                    teacher_name TEXT NOT NULL,
                    teacher_email TEXT,
                    school_year INTEGER,
                    grade_code TEXT,
                    subject_id TEXT,
                    action_summary TEXT NOT NULL,
                    details_json TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            cur.execute('ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS details_json TEXT')
        else:
            cur.execute('''
                CREATE TABLE IF NOT EXISTS teachers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    full_name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL,
                    state_json TEXT NOT NULL,
                    assigned_subjects TEXT DEFAULT '["ALL"]',
                    reset_code TEXT,
                    reset_expires TEXT,
                    must_change_password INTEGER DEFAULT 0,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            cur.execute("PRAGMA table_info(teachers)")
            cols = [c['name'] for c in cur.fetchall()]
            if 'reset_code' not in cols:
                cur.execute('ALTER TABLE teachers ADD COLUMN reset_code TEXT')
            if 'reset_expires' not in cols:
                cur.execute('ALTER TABLE teachers ADD COLUMN reset_expires TEXT')
            if 'must_change_password' not in cols:
                cur.execute('ALTER TABLE teachers ADD COLUMN must_change_password INTEGER DEFAULT 0')
            if 'assigned_subjects' not in cols:
                cur.execute('''ALTER TABLE teachers ADD COLUMN assigned_subjects TEXT DEFAULT '["ALL"]' ''')
            cur.execute('''
                CREATE TABLE IF NOT EXISTS school_shared_state (
                    id INTEGER PRIMARY KEY,
                    state_json TEXT NOT NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            cur.execute('''
                CREATE TABLE IF NOT EXISTS audit_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    teacher_id INTEGER,
                    teacher_name TEXT NOT NULL,
                    teacher_email TEXT,
                    school_year INTEGER,
                    grade_code TEXT,
                    subject_id TEXT,
                    action_summary TEXT NOT NULL,
                    details_json TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            cur.execute("PRAGMA table_info(audit_logs)")
            audit_cols = [c['name'] for c in cur.fetchall()]
            if 'details_json' not in audit_cols:
                cur.execute('ALTER TABLE audit_logs ADD COLUMN details_json TEXT')

        cur.execute('SELECT id FROM school_shared_state WHERE id = 1')
        if not cur.fetchone():
            initial_shared = DEFAULT_STATE
            cur.execute('SELECT state_json FROM teachers ORDER BY id ASC')
            for row in cur.fetchall():
                try:
                    parsed = json.loads(row['state_json'])
                    has_students = bool(parsed.get('students'))
                    has_years = any(
                        bool(v.get('students'))
                        for v in (parsed.get('yearsData') or {}).values()
                        if isinstance(v, dict)
                    )
                    if has_students or has_years:
                        initial_shared = parsed
                        break
                except Exception:
                    continue

            placeholder = '%s' if USE_POSTGRES else '?'
            cur.execute(
                f'INSERT INTO school_shared_state (id, state_json) VALUES (1, {placeholder})',
                (json.dumps(initial_shared, ensure_ascii=False),)
            )

        db.commit()


init_db()


def parse_assigned_subjects(raw_val):
    if not raw_val:
        return ['ALL']
    if isinstance(raw_val, list):
        return raw_val
    try:
        parsed = json.loads(raw_val)
        return parsed if isinstance(parsed, list) and len(parsed) > 0 else ['ALL']
    except Exception:
        return ['ALL']


def get_current_teacher_permissions():
    if session.get('is_admin'):
        return ['ALL']
    teacher_id = session.get('teacher_id')
    if not teacher_id:
        return []
    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'
    cur.execute(f'SELECT assigned_subjects FROM teachers WHERE id = {placeholder}', (teacher_id,))
    row = cur.fetchone()
    if not row:
        return ['ALL']
    return parse_assigned_subjects(row['assigned_subjects'])


def detect_state_changes(old_state, new_state):
    """Compara el estado anterior y el nuevo para describir en lenguaje claro qué acción exacta se realizó."""
    changes = []
    touched_subjects = set()

    year = new_state.get('schoolYear') or old_state.get('schoolYear') or 2026
    old_years = old_state.get('yearsData') or {}
    new_years = new_state.get('yearsData') or {}
    all_years = set(list(old_years.keys()) + list(new_years.keys()) + [str(year)])

    att_labels = {
        'P': 'Presente (P)',
        'A': 'Ausente (A)',
        '': 'Sin marcar',
        None: 'Sin marcar'
    }

    for y_key in sorted(all_years):
        if y_key == str(year):
            o_students = old_state.get('students') or (old_years.get(y_key) or {}).get('students') or []
            n_students = new_state.get('students') or (new_years.get(y_key) or {}).get('students') or []
            o_grades = old_state.get('grades') or (old_years.get(y_key) or {}).get('grades') or {}
            n_grades = new_state.get('grades') or (new_years.get(y_key) or {}).get('grades') or {}
            o_heads = old_state.get('headTeachers') or (old_years.get(y_key) or {}).get('headTeachers') or {}
            n_heads = new_state.get('headTeachers') or (new_years.get(y_key) or {}).get('headTeachers') or {}
        else:
            o_students = (old_years.get(y_key) or {}).get('students') or []
            n_students = (new_years.get(y_key) or {}).get('students') or []
            o_grades = (old_years.get(y_key) or {}).get('grades') or {}
            n_grades = (new_years.get(y_key) or {}).get('grades') or {}
            o_heads = (old_years.get(y_key) or {}).get('headTeachers') or {}
            n_heads = (new_years.get(y_key) or {}).get('headTeachers') or {}

        o_stu_map = {s.get('id'): s for s in o_students if s.get('id')}
        n_stu_map = {s.get('id'): s for s in n_students if s.get('id')}

        # 1. Alumnos agregados o eliminados
        added_ids = set(n_stu_map.keys()) - set(o_stu_map.keys())
        deleted_ids = set(o_stu_map.keys()) - set(n_stu_map.keys())

        if added_ids:
            acciones = []
            items_detail = []
            for sid in added_ids:
                st = n_stu_map[sid]
                g_name = GRADE_NAMES.get(st.get('grade'), st.get('grade', ''))
                desc = f"Registró al estudiante {st.get('name')} (RUT: {st.get('rut') or 'Sin RUT'}) en {g_name}"
                acciones.append(desc)
                items_detail.append({
                    'accion': 'Registró nuevo estudiante',
                    'campo': f"Estudiante ({g_name})",
                    'antes': 'No existía',
                    'despues': f"{st.get('name')} • RUT: {st.get('rut') or 'Sin RUT'}"
                })

            summary_txt = acciones[0] if len(acciones) == 1 else f"Registró {len(added_ids)} estudiantes nuevos en el curso"
            changes.append({
                'year': int(y_key) if y_key.isdigit() else year,
                'grade': new_state.get('currentGrade', ''),
                'subject': 'alumnos',
                'summary': summary_txt,
                'details': {
                    'tipo': 'Ingreso de Estudiantes',
                    'acciones': acciones,
                    'cambios': items_detail
                }
            })

        if deleted_ids:
            acciones = []
            items_detail = []
            for sid in deleted_ids:
                st = o_stu_map[sid]
                g_name = GRADE_NAMES.get(st.get('grade'), st.get('grade', ''))
                desc = f"Eliminó al estudiante {st.get('name')} de {g_name}"
                acciones.append(desc)
                items_detail.append({
                    'accion': 'Eliminó estudiante',
                    'campo': f"Estudiante ({g_name})",
                    'antes': f"{st.get('name')} • RUT: {st.get('rut') or 'Sin RUT'}",
                    'despues': 'Eliminado del curso'
                })

            summary_txt = acciones[0] if len(acciones) == 1 else f"Eliminó {len(deleted_ids)} estudiantes del curso"
            changes.append({
                'year': int(y_key) if y_key.isdigit() else year,
                'grade': new_state.get('currentGrade', ''),
                'subject': 'alumnos',
                'summary': summary_txt,
                'details': {
                    'tipo': 'Eliminación de Estudiantes',
                    'acciones': acciones,
                    'cambios': items_detail
                }
            })

        # 2. Edición de ficha de estudiante o asistencia
        att_changes_by_grade = {}
        for sid, n_stu in n_stu_map.items():
            o_stu = o_stu_map.get(sid)
            if not o_stu:
                continue

            ficha_diffs = []
            ficha_acciones = []
            if o_stu.get('name') != n_stu.get('name'):
                ficha_acciones.append(f"Cambió el nombre de '{o_stu.get('name')}' a '{n_stu.get('name')}'")
                ficha_diffs.append({'accion': 'Modificó nombre', 'campo': 'Nombre Completo', 'antes': o_stu.get('name') or '-', 'despues': n_stu.get('name') or '-'})
            if o_stu.get('rut') != n_stu.get('rut'):
                ficha_acciones.append(f"Modificó el RUT de {n_stu.get('name')} ({o_stu.get('rut') or 'Sin RUT'} → {n_stu.get('rut') or 'Sin RUT'})")
                ficha_diffs.append({'accion': 'Modificó RUT', 'campo': 'RUT', 'antes': o_stu.get('rut') or 'Sin RUT', 'despues': n_stu.get('rut') or 'Sin RUT'})
            if o_stu.get('grade') != n_stu.get('grade'):
                old_g = GRADE_NAMES.get(o_stu.get('grade'), o_stu.get('grade') or '-')
                new_g = GRADE_NAMES.get(n_stu.get('grade'), n_stu.get('grade') or '-')
                ficha_acciones.append(f"Cambió de curso a {n_stu.get('name')} ({old_g} → {new_g})")
                ficha_diffs.append({'accion': 'Cambió de curso', 'campo': 'Curso', 'antes': old_g, 'despues': new_g})

            if ficha_diffs:
                changes.append({
                    'year': int(y_key) if y_key.isdigit() else year,
                    'grade': n_stu.get('grade', ''),
                    'subject': 'alumnos',
                    'summary': ficha_acciones[0] if len(ficha_acciones) == 1 else f"Editó ficha de {n_stu.get('name')} ({len(ficha_diffs)} cambios)",
                    'details': {
                        'tipo': 'Edición de Ficha de Estudiante',
                        'estudiante': n_stu.get('name'),
                        'acciones': ficha_acciones,
                        'cambios': ficha_diffs
                    }
                })

            o_att = o_stu.get('attendanceCalendar') or {}
            n_att = n_stu.get('attendanceCalendar') or {}
            if o_att != n_att:
                g_code = n_stu.get('grade', '')
                att_changes_by_grade.setdefault(g_code, {'acciones': [], 'diffs': []})
                all_days = sorted(set(list(o_att.keys()) + list(n_att.keys())))
                for day_key in all_days:
                    old_m = o_att.get(day_key)
                    new_m = n_att.get(day_key)
                    if old_m != new_m:
                        old_lbl = att_labels.get(old_m, str(old_m or 'Sin marcar'))
                        new_lbl = att_labels.get(new_m, str(new_m or 'Sin marcar'))
                        att_changes_by_grade[g_code]['acciones'].append(
                            f"Marcó '{new_lbl}' a {n_stu.get('name')} el día {day_key} (antes: {old_lbl})"
                        )
                        att_changes_by_grade[g_code]['diffs'].append({
                            'accion': f"Marcó {new_lbl}",
                            'campo': f"{n_stu.get('name')} • Día {day_key}",
                            'antes': old_lbl,
                            'despues': new_lbl
                        })

        for g_code, att_info in att_changes_by_grade.items():
            g_name = GRADE_NAMES.get(g_code, g_code)
            accs = att_info['acciones']
            summary_txt = accs[0] if len(accs) == 1 else f"Modificó asistencia en {g_name} ({len(accs)} registros actualizados)"
            changes.append({
                'year': int(y_key) if y_key.isdigit() else year,
                'grade': g_code,
                'subject': 'asistencia',
                'summary': summary_txt,
                'details': {
                    'tipo': 'Registro de Asistencia',
                    'curso': g_name,
                    'acciones': accs[:100],
                    'cambios': att_info['diffs'][:100]
                }
            })

        # 3. Cambios de Profesor Jefe por curso
        for g_code in set(list(o_heads.keys()) + list(n_heads.keys())):
            if o_heads.get(g_code) != n_heads.get(g_code):
                g_name = GRADE_NAMES.get(g_code, g_code)
                old_t = o_heads.get(g_code) or 'Sin asignar'
                new_t = n_heads.get(g_code) or 'Sin asignar'
                changes.append({
                    'year': int(y_key) if y_key.isdigit() else year,
                    'grade': g_code,
                    'subject': 'alumnos',
                    'summary': f"Asignó a '{new_t}' como Profesor(a) Jefe de {g_name}",
                    'details': {
                        'tipo': 'Cambio de Profesor Jefe',
                        'curso': g_name,
                        'acciones': [f"Cambió Profesor(a) Jefe de {g_name}: de '{old_t}' a '{new_t}'"],
                        'cambios': [{'accion': 'Cambió Profesor Jefe', 'campo': f'Profesor Jefe ({g_name})', 'antes': old_t, 'despues': new_t}]
                    }
                })

        # 4. Cambios exactos en calificaciones (Ingresó / Modificó / Borró Nota)
        for sid in set(list(o_grades.keys()) + list(n_grades.keys())):
            stu_obj = n_stu_map.get(sid) or o_stu_map.get(sid) or {}
            stu_name = stu_obj.get('name', 'Estudiante')
            stu_grade = stu_obj.get('grade', new_state.get('currentGrade', ''))

            o_sem_map = o_grades.get(sid) or {}
            n_sem_map = n_grades.get(sid) or {}

            for sem in ('S1', 'S2'):
                o_sub_map = o_sem_map.get(sem) or {}
                n_sub_map = n_sem_map.get(sem) or {}
                for sub_id in set(list(o_sub_map.keys()) + list(n_sub_map.keys())):
                    o_arr = o_sub_map.get(sub_id) or []
                    n_arr = n_sub_map.get(sub_id) or []
                    if o_arr != n_arr:
                        touched_subjects.add(sub_id)
                        sub_label = SUBJECT_NAMES.get(sub_id, sub_id)
                        sem_label = '1° Semestre' if sem == 'S1' else '2° Semestre'
                        max_len = max(len(o_arr), len(n_arr), 10)
                        cell_diffs = []
                        acciones = []

                        for idx in range(max_len):
                            old_v = o_arr[idx] if idx < len(o_arr) else None
                            new_v = n_arr[idx] if idx < len(n_arr) else None
                            if old_v != new_v:
                                nota_num = f"Nota N{idx + 1}"
                                old_empty = old_v in (None, '')
                                new_empty = new_v in (None, '')

                                if old_empty and not new_empty:
                                    act_lbl = 'Ingresó nota nueva'
                                    frase = f"Ingresó {nota_num} ({new_v}) a {stu_name} en {sub_label} [{sem_label}]"
                                elif not old_empty and new_empty:
                                    act_lbl = 'Eliminó nota'
                                    frase = f"Eliminó {nota_num} (era {old_v}) de {stu_name} en {sub_label} [{sem_label}]"
                                else:
                                    act_lbl = 'Modificó nota existente'
                                    frase = f"Modificó {nota_num} de {stu_name} en {sub_label} [{sem_label}]: cambió de {old_v} a {new_v}"

                                acciones.append(frase)
                                cell_diffs.append({
                                    'accion': act_lbl,
                                    'campo': nota_num,
                                    'antes': str(old_v) if not old_empty else 'Vacío',
                                    'despues': str(new_v) if not new_empty else 'Vacío'
                                })

                        summary_txt = acciones[0] if len(acciones) == 1 else f"Editó {len(acciones)} notas de {stu_name} en {sub_label} [{sem_label}]"
                        changes.append({
                            'year': int(y_key) if y_key.isdigit() else year,
                            'grade': stu_grade,
                            'subject': sub_id,
                            'summary': summary_txt,
                            'details': {
                                'tipo': 'Edición de Calificaciones',
                                'estudiante': stu_name,
                                'curso': GRADE_NAMES.get(stu_grade, stu_grade),
                                'asignatura': sub_label,
                                'semestre': sem_label,
                                'acciones': acciones,
                                'cambios': cell_diffs
                            }
                        })

    return changes, touched_subjects


def send_recovery_email(to_email, full_name, code):
    if not BREVO_API_KEY or not MAIL_USER:
        raise RuntimeError('Faltan las variables BREVO_API_KEY o MAIL_USER en el servidor.')

    html_body = f"""
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #172554; color: #ffffff; padding: 20px; text-align: center; border-bottom: 4px solid #facc15;">
            <h2 style="margin: 0; font-size: 16px;">ESCUELA GARCÍA HURTADO DE MENDOZA</h2>
            <p style="margin: 4px 0 0; font-size: 12px; color: #fde047;">Recuperación de Contraseña Docente</p>
        </div>
        <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.5;">
            <p>Hola <strong>{full_name}</strong>,</p>
            <p>Recibimos una solicitud para restablecer tu contraseña en el Libro de Clases Digital. Tu código de verificación es:</p>
            <div style="background-color: #eff6ff; border: 2px dashed #1d4ed8; border-radius: 8px; padding: 14px; text-align: center; margin: 18px 0;">
                <span style="font-size: 28px; font-weight: 900; letter-spacing: 6px; color: #1e3a8a;">{code}</span>
            </div>
            <p style="font-size: 12px; color: #64748b;">Este código es válido por <strong>15 minutos</strong>. Si no solicitaste este cambio, puedes ignorar este correo.</p>
        </div>
    </div>
    """

    payload = {
        'sender': {'name': 'Libro de Clases GHM', 'email': MAIL_USER},
        'to': [{'email': to_email, 'name': full_name}],
        'subject': f'{code} es tu código de recuperación • Escuela García Hurtado de Mendoza',
        'htmlContent': html_body
    }

    req = urllib.request.Request(
        'https://api.brevo.com/v3/smtp/email',
        data=json.dumps(payload).encode('utf-8'),
        headers={
            'accept': 'application/json',
            'api-key': BREVO_API_KEY,
            'content-type': 'application/json'
        },
        method='POST'
    )

    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            if resp.status not in (200, 201, 202):
                raise RuntimeError(f'Error HTTP {resp.status} al enviar correo.')
    except urllib.error.HTTPError as e:
        detail = e.read().decode('utf-8', errors='ignore')
        raise RuntimeError(f'Error de envío ({e.code}): {detail}')


def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'teacher_id' not in session and not session.get('is_admin'):
            if request.path.startswith('/api/'):
                return jsonify({'status': 'error', 'message': 'No autorizado'}), 401
            return redirect(url_for('login_page'))

        if session.get('must_change_password') and request.path not in ('/cambiar-clave', '/api/first-password-change', '/logout'):
            if request.path.startswith('/api/'):
                return jsonify({'status': 'error', 'message': 'Debes cambiar tu contraseña inicial primero.'}), 403
            return redirect(url_for('first_password_page'))

        return f(*args, **kwargs)
    return decorated_function


def admin_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if not session.get('is_admin'):
            if request.path.startswith('/api/'):
                return jsonify({'status': 'error', 'message': 'Acceso exclusivo para administrador.'}), 403
            return redirect(url_for('login_page'))
        return f(*args, **kwargs)
    return decorated_function


@app.route('/')
@login_required
def index():
    db = get_db()
    cur = db.cursor()
    cur.execute('SELECT full_name FROM teachers ORDER BY full_name ASC')
    teachers_list = [r['full_name'] for r in cur.fetchall()]
    current_teacher = session.get('teacher_name', 'Docente')
    if current_teacher and current_teacher not in teachers_list:
        teachers_list.insert(0, current_teacher)
    assigned_subjects = get_current_teacher_permissions()
    return render_template(
        'index.html',
        teacher_name=current_teacher,
        teachers=teachers_list,
        assigned_subjects=assigned_subjects,
        is_admin=bool(session.get('is_admin'))
    )


@app.route('/descargar-app-escritorio')
@login_required
def descargar_app_escritorio():
    app_url = request.host_url.rstrip('/')
    bat_content = f"""@echo off
title Sistema de Calificaciones - Escuela Garcia Hurtado de Mendoza
start "" msedge --app="{app_url}" || start "" chrome --app="{app_url}" || start "" "{app_url}"
exit
"""
    return Response(
        bat_content,
        mimetype='application/octet-stream',
        headers={
            'Content-Disposition': 'attachment; filename=Calificaciones_GHM_Escritorio.bat'
        }
    )


@app.route('/login', methods=['GET'])
def login_page():
    if session.get('is_admin'):
        return redirect(url_for('admin_page'))
    if session.get('must_change_password'):
        return redirect(url_for('first_password_page'))
    if 'teacher_id' in session:
        return redirect(url_for('index'))
    return render_template('login.html')


@app.route('/cambiar-clave', methods=['GET'])
def first_password_page():
    if 'teacher_id' not in session:
        return redirect(url_for('login_page'))
    if not session.get('must_change_password'):
        return redirect(url_for('index'))
    return render_template('first_password.html', teacher_name=session.get('teacher_name', 'Docente'))


@app.route('/api/first-password-change', methods=['POST'])
def first_password_change():
    if 'teacher_id' not in session:
        return jsonify({'status': 'error', 'message': 'Sesión no válida.'}), 401

    data = request.get_json() or {}
    new_password = data.get('new_password', '')
    confirm_password = data.get('confirm_password', '')

    if len(new_password) < 4:
        return jsonify({'status': 'error', 'message': 'La nueva contraseña debe tener al menos 4 caracteres.'}), 400

    if new_password != confirm_password:
        return jsonify({'status': 'error', 'message': 'Las contraseñas no coinciden.'}), 400

    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'
    false_val = False if USE_POSTGRES else 0

    cur.execute(f'SELECT password_hash FROM teachers WHERE id = {placeholder}', (session['teacher_id'],))
    teacher = cur.fetchone()
    if teacher and check_password_hash(teacher['password_hash'], new_password):
        return jsonify({'status': 'error', 'message': 'Debes elegir una contraseña distinta a la contraseña inicial.'}), 400

    new_hash = generate_password_hash(new_password)
    cur.execute(
        f'UPDATE teachers SET password_hash = {placeholder}, must_change_password = {placeholder} WHERE id = {placeholder}',
        (new_hash, false_val, session['teacher_id'])
    )
    db.commit()

    session['must_change_password'] = False
    return jsonify({'status': 'ok'})


# ==========================================
# RUTAS EXCLUSIVAS DE ADMINISTRADOR
# ==========================================

@app.route('/api/admin-login', methods=['POST'])
def admin_login():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if email == ADMIN_EMAIL and password == ADMIN_PASSWORD:
        session.clear()
        session.permanent = True
        session['is_admin'] = True
        session['teacher_name'] = 'Administrador EGHM'
        session['teacher_email'] = ADMIN_EMAIL
        return jsonify({'status': 'ok', 'redirect': url_for('admin_page')})

    return jsonify({'status': 'error', 'message': 'Credenciales de administrador incorrectas.'}), 401


@app.route('/admin', methods=['GET'])
@admin_required
def admin_page():
    return render_template('admin.html', admin_email=ADMIN_EMAIL, subjects=SUBJECT_NAMES)


@app.route('/api/admin/users', methods=['GET'])
@admin_required
def admin_list_users():
    db = get_db()
    cur = db.cursor()
    cur.execute('SELECT id, full_name, email, assigned_subjects, must_change_password, created_at FROM teachers ORDER BY id DESC')
    rows = cur.fetchall()
    users = []
    for r in rows:
        created = r['created_at']
        users.append({
            'id': r['id'],
            'full_name': r['full_name'],
            'email': r['email'],
            'assigned_subjects': parse_assigned_subjects(r['assigned_subjects']),
            'must_change_password': bool(r['must_change_password']),
            'created_at': str(created)[:19] if created else '-'
        })
    return jsonify({'status': 'ok', 'users': users})


@app.route('/api/admin/users', methods=['POST'])
@admin_required
def admin_create_user():
    data = request.get_json() or {}
    full_name = data.get('full_name', '').strip()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    assigned_subjects = data.get('assigned_subjects') or ['ALL']

    if not isinstance(assigned_subjects, list) or len(assigned_subjects) == 0:
        assigned_subjects = ['ALL']

    if not full_name or not email or len(password) < 4:
        return jsonify({'status': 'error', 'message': 'Completa todos los campos (contraseña mín. 4 caracteres).'}), 400

    if email == ADMIN_EMAIL:
        return jsonify({'status': 'error', 'message': 'Ese correo pertenece a la cuenta de administrador.'}), 400

    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'
    true_val = True if USE_POSTGRES else 1

    cur.execute(f'SELECT id FROM teachers WHERE email = {placeholder}', (email,))
    if cur.fetchone():
        return jsonify({'status': 'error', 'message': 'Ya existe un docente con ese correo.'}), 409

    pw_hash = generate_password_hash(password)
    initial_json = json.dumps(DEFAULT_STATE, ensure_ascii=False)
    subjects_json = json.dumps(assigned_subjects, ensure_ascii=False)

    cur.execute(
        f'INSERT INTO teachers (full_name, email, password_hash, state_json, assigned_subjects, must_change_password) VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder})',
        (full_name, email, pw_hash, initial_json, subjects_json, true_val)
    )
    db.commit()
    return jsonify({'status': 'ok', 'message': f'Cuenta creada para {full_name}. Se le pedirá cambiar la clave al entrar por primera vez.'})


@app.route('/api/admin/users/<int:user_id>/subjects', methods=['PUT'])
@admin_required
def admin_update_user_subjects(user_id):
    data = request.get_json() or {}
    assigned_subjects = data.get('assigned_subjects') or []
    if not isinstance(assigned_subjects, list) or len(assigned_subjects) == 0:
        return jsonify({'status': 'error', 'message': 'Debes seleccionar al menos una asignatura o Todas.'}), 400

    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'
    subjects_json = json.dumps(assigned_subjects, ensure_ascii=False)

    cur.execute(f'UPDATE teachers SET assigned_subjects = {placeholder} WHERE id = {placeholder}', (subjects_json, user_id))
    db.commit()
    return jsonify({'status': 'ok', 'message': 'Asignaturas del docente actualizadas correctamente.'})


@app.route('/api/admin/users/<int:user_id>', methods=['DELETE'])
@admin_required
def admin_delete_user(user_id):
    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'

    cur.execute(f'SELECT id, full_name FROM teachers WHERE id = {placeholder}', (user_id,))
    user = cur.fetchone()
    if not user:
        return jsonify({'status': 'error', 'message': 'Usuario no encontrado.'}), 404

    cur.execute(f'DELETE FROM teachers WHERE id = {placeholder}', (user_id,))
    db.commit()
    return jsonify({'status': 'ok', 'message': f'Cuenta de {user["full_name"]} eliminada.'})


@app.route('/api/admin/audit-logs', methods=['GET'])
@admin_required
def admin_get_audit_logs():
    filter_date = request.args.get('date', '').strip()
    filter_subject = request.args.get('subject', '').strip()

    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'

    conditions = []
    params = []

    if filter_date:
        if USE_POSTGRES:
            conditions.append(f"DATE(created_at) = {placeholder}")
        else:
            conditions.append(f"substr(created_at, 1, 10) = {placeholder}")
        params.append(filter_date)

    if filter_subject and filter_subject != 'ALL':
        conditions.append(f"subject_id = {placeholder}")
        params.append(filter_subject)

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    query = f"""
        SELECT id, teacher_name, teacher_email, school_year, grade_code, subject_id, action_summary, details_json, created_at
        FROM audit_logs
        {where_clause}
        ORDER BY id DESC
        LIMIT 300
    """
    cur.execute(query, tuple(params))
    rows = cur.fetchall()

    logs = []
    for r in rows:
        sub_id = r['subject_id'] or ''
        sub_label = (
            'Nómina de Alumnos' if sub_id == 'alumnos' else
            'Asistencia' if sub_id == 'asistencia' else
            SUBJECT_NAMES.get(sub_id, sub_id or 'General')
        )
        parsed_details = None
        if r['details_json']:
            try:
                parsed_details = json.loads(r['details_json'])
            except Exception:
                parsed_details = None

        logs.append({
            'id': r['id'],
            'teacher_name': r['teacher_name'],
            'teacher_email': r['teacher_email'] or '-',
            'school_year': r['school_year'] or '-',
            'grade_code': r['grade_code'] or '-',
            'grade_label': GRADE_NAMES.get(r['grade_code'], r['grade_code'] or '-'),
            'subject_id': sub_id,
            'subject_label': sub_label,
            'action_summary': r['action_summary'],
            'details': parsed_details,
            'created_at': str(r['created_at'])[:19]
        })

    return jsonify({'status': 'ok', 'logs': logs})


# ==========================================
# AUTENTICACIÓN DOCENTE Y RECUPERACIÓN
# ==========================================

@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'

    cur.execute(f'SELECT * FROM teachers WHERE email = {placeholder}', (email,))
    teacher = cur.fetchone()

    if not teacher or not check_password_hash(teacher['password_hash'], password):
        return jsonify({'status': 'error', 'message': 'Correo o contraseña incorrectos.'}), 401

    must_change = bool(teacher['must_change_password'])
    session.clear()
    session.permanent = True
    session['teacher_id'] = teacher['id']
    session['teacher_name'] = teacher['full_name']
    session['teacher_email'] = teacher['email']
    session['must_change_password'] = must_change

    return jsonify({
        'status': 'ok',
        'redirect': url_for('first_password_page') if must_change else url_for('index')
    })


@app.route('/api/forgot-password', methods=['POST'])
def forgot_password():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()

    if not email:
        return jsonify({'status': 'error', 'message': 'Ingresa tu correo electrónico.'}), 400

    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'

    cur.execute(f'SELECT id, full_name FROM teachers WHERE email = {placeholder}', (email,))
    teacher = cur.fetchone()

    if not teacher:
        return jsonify({'status': 'error', 'message': 'No existe ninguna cuenta con ese correo electrónico.'}), 404

    code = f'{random.randint(100000, 999999)}'
    expires_at = datetime.utcnow() + timedelta(minutes=15)
    expires_val = expires_at if USE_POSTGRES else expires_at.isoformat()

    try:
        send_recovery_email(email, teacher['full_name'], code)
    except Exception as e:
        return jsonify({'status': 'error', 'message': f'No se pudo enviar el correo: {str(e)}'}), 500

    cur.execute(
        f'UPDATE teachers SET reset_code = {placeholder}, reset_expires = {placeholder} WHERE id = {placeholder}',
        (code, expires_val, teacher['id'])
    )
    db.commit()
    return jsonify({'status': 'ok', 'message': 'Te enviamos un código de 6 dígitos a tu correo.'})


@app.route('/api/reset-password', methods=['POST'])
def reset_password():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    code = data.get('code', '').strip()
    new_password = data.get('new_password', '')

    if not email or not code or len(new_password) < 4:
        return jsonify({
            'status': 'error',
            'message': 'Completa tu correo, el código de 6 dígitos y la nueva contraseña (mín. 4 caracteres).'
        }), 400

    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'
    false_val = False if USE_POSTGRES else 0

    cur.execute(
        f'SELECT id, full_name, email, reset_code, reset_expires FROM teachers WHERE email = {placeholder}',
        (email,)
    )
    teacher = cur.fetchone()

    if not teacher or not teacher['reset_code'] or teacher['reset_code'] != code:
        return jsonify({'status': 'error', 'message': 'El código ingresado es incorrecto.'}), 400

    expires_raw = teacher['reset_expires']
    expires_dt = expires_raw if isinstance(expires_raw, datetime) else datetime.fromisoformat(str(expires_raw))
    if datetime.utcnow() > expires_dt:
        return jsonify({'status': 'error', 'message': 'El código expiró. Solicita uno nuevo.'}), 400

    new_hash = generate_password_hash(new_password)
    cur.execute(
        f'UPDATE teachers SET password_hash = {placeholder}, reset_code = NULL, reset_expires = NULL, must_change_password = {placeholder} WHERE id = {placeholder}',
        (new_hash, false_val, teacher['id'])
    )
    db.commit()

    session.clear()
    session.permanent = True
    session['teacher_id'] = teacher['id']
    session['teacher_name'] = teacher['full_name']
    session['teacher_email'] = teacher['email']
    session['must_change_password'] = False
    return jsonify({'status': 'ok', 'message': 'Contraseña actualizada correctamente.'})


@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('login_page'))


# ==========================================
# SINCRONIZACIÓN DE ESTADO ACADÉMICO + AUDITORÍA
# ==========================================

@app.route('/api/state', methods=['GET'])
@login_required
def get_state():
    db = get_db()
    cur = db.cursor()
    cur.execute('SELECT state_json FROM school_shared_state WHERE id = 1')
    shared = cur.fetchone()
    state_obj = DEFAULT_STATE.copy()
    if shared:
        try:
            state_obj = json.loads(shared['state_json'])
        except Exception:
            state_obj = DEFAULT_STATE.copy()

    state_obj['assignedSubjects'] = get_current_teacher_permissions()
    state_obj['isAdmin'] = bool(session.get('is_admin'))
    return jsonify(state_obj)


@app.route('/api/state', methods=['POST'])
@login_required
def update_state():
    data = request.get_json()
    if data is None:
        return jsonify({'status': 'error', 'message': 'Datos inválidos'}), 400

    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'

    # Cargar estado anterior para comparar cambios y validar permisos
    cur.execute('SELECT state_json FROM school_shared_state WHERE id = 1')
    shared = cur.fetchone()
    old_state = DEFAULT_STATE
    if shared:
        try:
            old_state = json.loads(shared['state_json'])
        except Exception:
            old_state = DEFAULT_STATE

    allowed_subjects = get_current_teacher_permissions()
    is_admin = bool(session.get('is_admin'))
    changes, touched_subjects = detect_state_changes(old_state, data)

    # Bloquear en servidor si un docente (no admin) intenta modificar la nómina de alumnos
    if not is_admin and any(ch.get('subject') == 'alumnos' for ch in changes):
        return jsonify({
            'status': 'error',
            'message': 'Solo el Administrador puede registrar, modificar o eliminar estudiantes.'
        }), 403

    # Bloquear en servidor si el docente intentó modificar una asignatura no asignada
    if 'ALL' not in allowed_subjects and touched_subjects:
        unauthorized = [s for s in touched_subjects if s not in allowed_subjects]
        if unauthorized:
            unauth_names = ', '.join(SUBJECT_NAMES.get(s, s) for s in unauthorized)
            return jsonify({
                'status': 'error',
                'message': f'No tienes permiso para modificar notas de: {unauth_names}.'
            }), 403

    # No guardar campos auxiliares de sesión dentro del JSON compartido
    clean_data = {k: v for k, v in data.items() if k not in ('assignedSubjects', 'isAdmin')}
    state_str = json.dumps(clean_data, ensure_ascii=False)

    if USE_POSTGRES:
        cur.execute(
            '''
            INSERT INTO school_shared_state (id, state_json, updated_at)
            VALUES (1, %s, CURRENT_TIMESTAMP)
            ON CONFLICT (id) DO UPDATE SET state_json = EXCLUDED.state_json, updated_at = CURRENT_TIMESTAMP
            ''',
            (state_str,)
        )
    else:
        cur.execute(
            f'INSERT OR REPLACE INTO school_shared_state (id, state_json, updated_at) VALUES (1, {placeholder}, CURRENT_TIMESTAMP)',
            (state_str,)
        )

    # Guardar registros de auditoría si hubo ediciones reales
    if changes:
        t_id = session.get('teacher_id')
        t_name = session.get('teacher_name', 'Docente')
        t_email = session.get('teacher_email', '')
        ts_val = now_chile() if USE_POSTGRES else now_chile().strftime('%Y-%m-%d %H:%M:%S')

        for ch in changes:
            details_str = json.dumps(ch.get('details'), ensure_ascii=False) if ch.get('details') else None
            cur.execute(
                f'''
                INSERT INTO audit_logs (teacher_id, teacher_name, teacher_email, school_year, grade_code, subject_id, action_summary, details_json, created_at)
                VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder})
                ''',
                (t_id, t_name, t_email, ch['year'], ch['grade'], ch['subject'], ch['summary'], details_str, ts_val)
            )

    db.commit()
    return jsonify({'status': 'ok'})


@app.route('/health-check', methods=['GET', 'HEAD'])
def health_check():
    try:
        db = get_db()
        cur = db.cursor()
        cur.execute('SELECT id FROM school_shared_state WHERE id = 1')
        cur.fetchone()
        return 'OK - Servidor y BD activos', 200
    except Exception as e:
        return f'Error BD: {str(e)}', 500


if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=False)
