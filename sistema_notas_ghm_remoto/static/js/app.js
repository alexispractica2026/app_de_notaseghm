let __deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    __deferredInstallPrompt = e;
});

async function installOrDownloadDesktopApp() {
    if (__deferredInstallPrompt) {
        __deferredInstallPrompt.prompt();
        const { outcome } = await __deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') {
            showToast('Aplicación instalada en tu escritorio.', 'success');
        }
        __deferredInstallPrompt = null;
        return;
    }

    window.location.href = '/descargar-app-escritorio';
    showToast('Descargando lanzador de escritorio (Calificaciones_GHM_Escritorio.bat)...', 'info');
}

document.addEventListener('DOMContentLoaded', async () => {
    const workspaceSection = document.querySelector('main section');
    if (workspaceSection) {
        ['tab-content-alumnos', 'tab-content-calificaciones', 'tab-content-asistencia', 'tab-content-informes', 'tab-content-exportar'].forEach(id => {
            const pane = document.getElementById(id);
            if (pane && pane.parentElement !== workspaceSection) {
                workspaceSection.appendChild(pane);
            }
        });
    }

    await fetchInitialState();
    populateSubjectSelectors();
    renderAll();

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            const activeTag = document.activeElement?.tagName;
            if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
                e.preventDefault();
                undoLastChange();
            }
        }
    });
});

function populateSubjectSelectors() {
    const optionsHtml = SUBJECTS.map(s => {
        const allowed = canEditSubject(s.id);
        return `<option value="${s.id}">${allowed ? s.name : `🔒 ${s.name} (Solo lectura)`}</option>`;
    }).join('');

    ['global-subject-selector', 'subject-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = optionsHtml;
    });

    const editGradeSel = document.getElementById('edit-student-grade');
    if (editGradeSel) {
        editGradeSel.innerHTML = Object.entries(GRADE_LABELS)
            .map(([val, label]) => `<option value="${val}">${label}</option>`)
            .join('');
    }
}

function switchTab(tab) {
    const tabs = [
        'alumnos',
        'calificaciones',
        'asistencia',
        'informes',
        'exportar'
    ];

    if (!tabs.includes(tab)) return;

    tabs.forEach(name => {
        const pane = document.getElementById(`tab-content-${name}`);
        const button = document.getElementById(`tab-btn-${name}`);

        if (pane) {
            pane.classList.toggle('hidden', name !== tab);
        }

        if (button) {
            button.classList.toggle('bg-blue-50', name === tab);
            button.classList.toggle('text-blue-700', name === tab);
            button.classList.toggle('text-gray-600', name !== tab);
        }
    });
}
