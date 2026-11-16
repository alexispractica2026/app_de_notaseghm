async function fetchInitialState() {
    try {
        const res = await fetch('/api/state');
        if (res.status === 401) {
            window.location.href = '/login';
            return;
        }
        if (res.ok) {
            const serverState = await res.json();
            if (serverState && Array.isArray(serverState.students)) {
                state = serverState;
                normalizeState();
                return;
            }
        }
    } catch (err) {
        console.error('Error al cargar desde el servidor:', err);
    }
    normalizeState();
}

function normalizeState() {
    if (!Array.isArray(state.students)) state.students = [];
    if (!state.grades || typeof state.grades !== 'object') state.grades = {};
    if (!state.headTeachers || typeof state.headTeachers !== 'object') state.headTeachers = {};
    if (!state.schoolYear) state.schoolYear = 2026;
    if (!state.currentSubject) state.currentSubject = 'lenguaje';
    if (!state.currentGrade) state.currentGrade = '1B';
    if (!state.currentSemester) state.currentSemester = 'S1';
    if (!state.currentAttendanceMonth) state.currentAttendanceMonth = `${state.schoolYear}-03`;

    state.students.forEach(s => {
        if (!s.attendance) s.attendance = { total: 45, attended: 45 };
        if (!s.attendanceCalendar || typeof s.attendanceCalendar !== 'object') s.attendanceCalendar = {};
        if (!s.attendanceObs || typeof s.attendanceObs !== 'object') {
            s.attendanceObs = { S1: '', S2: '' };
        }
        if (!state.grades[s.id]) state.grades[s.id] = { S1: {}, S2: {} };
        if (Array.isArray(state.grades[s.id].lenguaje)) {
            const old = state.grades[s.id];
            state.grades[s.id] = { S1: old, S2: {} };
        }
        if (!state.grades[s.id].S1) state.grades[s.id].S1 = {};
        if (!state.grades[s.id].S2) state.grades[s.id].S2 = {};
    });
}

let saveTimeout = null;
function syncState() {
    const badge = document.getElementById('save-status-badge');
    if (badge) {
        badge.innerHTML = `<i data-lucide="refresh-cw" class="w-3.5 h-3.5 animate-spin text-yellow-300"></i> Guardando...`;
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }

    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(async () => {
        try {
            const res = await fetch('/api/state', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(state)
            });
            if (res.status === 401) {
                window.location.href = '/login';
                return;
            }
            if (badge && res.ok) {
                badge.innerHTML = `<i data-lucide="cloud-check" class="w-3.5 h-3.5"></i> Guardado en servidor`;
                if (typeof lucide !== 'undefined') lucide.createIcons();
            }
        } catch (err) {
            if (badge) {
                badge.innerHTML = `<i data-lucide="wifi-off" class="w-3.5 h-3.5 text-red-400"></i> Sin conexión`;
                if (typeof lucide !== 'undefined') lucide.createIcons();
            }
        }
    }, 350);
}
