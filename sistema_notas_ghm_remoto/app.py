import json
import os
import random
import sqlite3
import urllib.request
import urllib.error
from datetime import datetime, timedelta
from functools import wraps
from flask import Flask, render_template, request, jsonify, session, redirect, url_for, g
from werkzeug.security import generate_password_hash, check_password_hash

# Soporte para PostgreSQL en la nube (Supabase / Neon / Render) con psycopg3
DATABASE_URL = os.environ.get('DATABASE_URL', '').strip()
if DATABASE_URL.startswith('postgres://'):
    DATABASE_URL = DATABASE_URL.replace('postgres://', 'postgresql://', 1)

USE_POSTGRES = bool(DATABASE_URL)
if USE_POSTGRES:
    import psycopg
    from psycopg.rows import dict_row

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'ghm_osorno_clave_secreta_multigrado_2026')
SQLITE_PATH = os.environ.get('SQLITE_PATH', 'escuela_ghm.db')

# Configuración API de correo HTTPS (Brevo) para evitar bloqueo de puertos SMTP en Render
BREVO_API_KEY = os.environ.get('BREVO_API_KEY', '').strip()
MAIL_USER = os.environ.get('MAIL_USER', '').strip()

DEFAULT_STATE = {
    'students': [],
    'grades': {},
    'currentSubject': 'lenguaje',
    'currentGrade': '1B'
}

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
                    reset_code TEXT,
                    reset_expires TIMESTAMP,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            cur.execute('ALTER TABLE teachers ADD COLUMN IF NOT EXISTS reset_code TEXT')
            cur.execute('ALTER TABLE teachers ADD COLUMN IF NOT EXISTS reset_expires TIMESTAMP')
            cur.execute('''
                CREATE TABLE IF NOT EXISTS school_shared_state (
                    id INTEGER PRIMARY KEY,
                    state_json TEXT NOT NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
        else:
            cur.execute('''
                CREATE TABLE IF NOT EXISTS teachers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    full_name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL,
                    state_json TEXT NOT NULL,
                    reset_code TEXT,
                    reset_expires TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            cur.execute("PRAGMA table_info(teachers)")
            cols = [c['name'] for c in cur.fetchall()]
            if 'reset_code' not in cols:
                cur.execute('ALTER TABLE teachers ADD COLUMN reset_code TEXT')
            if 'reset_expires' not in cols:
                cur.execute('ALTER TABLE teachers ADD COLUMN reset_expires TEXT')
            cur.execute('''
                CREATE TABLE IF NOT EXISTS school_shared_state (
                    id INTEGER PRIMARY KEY,
                    state_json TEXT NOT NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')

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

def send_recovery_email(to_email, full_name, code):
    if not BREVO_API_KEY or not MAIL_USER:
        raise RuntimeError('Faltan las variables BREVO_API_KEY o MAIL_USER en Render.')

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
        if 'teacher_id' not in session:
            if request.path.startswith('/api/'):
                return jsonify({'status': 'error', 'message': 'No autorizado'}), 401
            return redirect(url_for('login_page'))
        return f(*args, **kwargs)
    return decorated_function

@app.route('/')
@login_required
def index():
    return render_template('index.html', teacher_name=session.get('teacher_name', 'Docente'))

@app.route('/login', methods=['GET'])
def login_page():
    if 'teacher_id' in session:
        return redirect(url_for('index'))
    return render_template('login.html')

@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json() or {}
    full_name = data.get('full_name', '').strip()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not full_name or not email or len(password) < 4:
        return jsonify({'status': 'error', 'message': 'Completa todos los campos (contraseña mín. 4 caracteres).'}), 400

    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'

    cur.execute(f'SELECT id FROM teachers WHERE email = {placeholder}', (email,))
    if cur.fetchone():
        return jsonify({'status': 'error', 'message': 'Este correo ya está registrado.'}), 409

    pw_hash = generate_password_hash(password)
    initial_json = json.dumps(DEFAULT_STATE, ensure_ascii=False)

    if USE_POSTGRES:
        cur.execute(
            'INSERT INTO teachers (full_name, email, password_hash, state_json) VALUES (%s, %s, %s, %s) RETURNING id',
            (full_name, email, pw_hash, initial_json)
        )
        new_id = cur.fetchone()['id']
    else:
        cur.execute(
            'INSERT INTO teachers (full_name, email, password_hash, state_json) VALUES (?, ?, ?, ?)',
            (full_name, email, pw_hash, initial_json)
        )
        new_id = cur.lastrowid

    db.commit()
    session['teacher_id'] = new_id
    session['teacher_name'] = full_name
    return jsonify({'status': 'ok'})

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

    session['teacher_id'] = teacher['id']
    session['teacher_name'] = teacher['full_name']
    return jsonify({'status': 'ok'})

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

    cur.execute(
        f'SELECT id, full_name, reset_code, reset_expires FROM teachers WHERE email = {placeholder}',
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
        f'UPDATE teachers SET password_hash = {placeholder}, reset_code = NULL, reset_expires = NULL WHERE id = {placeholder}',
        (new_hash, teacher['id'])
    )
    db.commit()

    session['teacher_id'] = teacher['id']
    session['teacher_name'] = teacher['full_name']
    return jsonify({'status': 'ok', 'message': 'Contraseña actualizada correctamente.'})

@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('login_page'))

@app.route('/api/state', methods=['GET'])
@login_required
def get_state():
    db = get_db()
    cur = db.cursor()
    cur.execute('SELECT state_json FROM school_shared_state WHERE id = 1')
    shared = cur.fetchone()
    if not shared:
        return jsonify(DEFAULT_STATE)
    try:
        return jsonify(json.loads(shared['state_json']))
    except Exception:
        return jsonify(DEFAULT_STATE)

@app.route('/api/state', methods=['POST'])
@login_required
def update_state():
    data = request.get_json()
    if data is None:
        return jsonify({'status': 'error', 'message': 'Datos inválidos'}), 400
    db = get_db()
    cur = db.cursor()
    placeholder = '%s' if USE_POSTGRES else '?'
    state_str = json.dumps(data, ensure_ascii=False)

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

    db.commit()
    return jsonify({'status': 'ok'})

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=False)
