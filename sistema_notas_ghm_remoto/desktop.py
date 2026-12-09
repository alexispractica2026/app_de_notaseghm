import os
import threading
import time
import socket
import webview

# Si quieres que la app de escritorio se conecte a la misma BD de la nube,
# puedes definir aquí tu DATABASE_URL de Supabase/Render (o dejarlo vacío para usar SQLite local)
# os.environ['DATABASE_URL'] = 'postgresql://usuario:clave@host:5432/postgres'

from app import app


def get_free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def start_flask(port):
    app.run(host='127.0.0.1', port=port, debug=False, use_reloader=False)


if __name__ == '__main__':
    port = get_free_port()
    server_thread = threading.Thread(target=start_flask, args=(port,), daemon=True)
    server_thread.start()

    # Espera breve a que Flask esté listo
    time.sleep(1.0)

    webview.create_window(
        title='Sistema de Calificaciones - Escuela García Hurtado de Mendoza',
        url=f'http://127.0.0.1:{port}',
        width=1360,
        height=840,
        min_size=(1024, 700),
        confirm_close=True
    )
    webview.start()
