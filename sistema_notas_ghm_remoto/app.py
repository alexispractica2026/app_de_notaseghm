import json
import os
import sqlite3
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
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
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
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            cur.execute('''
                CREATE TABLE IF NOT EXISTS school_shared_state (
                    id INTEGER PRIMARY KEY,
                    state_json TEXT NOT NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')

        # Si aún no existe el estado compartido global, migra los datos del profesor que ya tenga alumnos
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

# Inicializar tablas automáticamente al arrancar con Gunicorn o Python
init_db()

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
