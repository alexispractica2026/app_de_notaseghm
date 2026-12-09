import os
import sys
import subprocess
import threading
import time
import socket
import webview

from app import app


def create_windows_shortcuts():
    if sys.platform != 'win32':
        return
    try:
        exe_path = os.path.abspath(sys.executable if getattr(sys, 'frozen', False) else __file__)
        work_dir = os.path.dirname(exe_path)
        desktop_dir = os.path.join(os.path.expanduser('~'), 'Desktop')
        if not os.path.isdir(desktop_dir):
            desktop_dir = os.path.join(os.environ.get('USERPROFILE', ''), 'Desktop')

        shortcut_path = os.path.join(desktop_dir, 'Sistema Calificaciones GHM.lnk')
        if os.path.exists(shortcut_path):
            return

        ps_script = (
            f'$ws = New-Object -ComObject WScript.Shell; '
            f'$s = $ws.CreateShortcut("{shortcut_path}"); '
            f'$s.TargetPath = "{exe_path}"; '
            f'$s.WorkingDirectory = "{work_dir}"; '
            f'$s.IconLocation = "{exe_path},0"; '
            f'$s.Description = "Sistema de Calificaciones - Escuela García Hurtado de Mendoza"; '
            f'$s.Save()'
        )
        subprocess.run(
            ['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps_script],
            creationflags=0x08000000,
            check=False
        )
    except Exception:
        pass


def get_free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def start_flask(port):
    app.run(host='127.0.0.1', port=port, debug=False, use_reloader=False)


if __name__ == '__main__':
    create_windows_shortcuts()
    port = get_free_port()
    server_thread = threading.Thread(target=start_flask, args=(port,), daemon=True)
    server_thread.start()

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
