let syncTimer = null;

function normalizeState() {
    if (!state || typeof state !== 'object') state = {};
    if (!state.schoolYear) state.schoolYear = 2026;
    if (!state.currentGrade) state.currentGrade = '1B';
    if (!state.currentSubject) state.currentSubject = 'lenguaje';
    if (!state.currentSemester) state.currentSemester = 'S1';
    if (!state.currentAttendanceMonth) state.currentAttendanceMonth = `${state.schoolYear}-03`;
    if (!Array.isArray(state.assignedSubjects) || state.assignedSubjects.length === 0) {
        state.assignedSubjects = ['ALL'];
    }
    if (!state.yearsData || typeof state.yearsData !== 'object') state.yearsData = {};

    const yKey = String(state.schoolYear);

    if (!state.yearsData[yKey]) {
        state.yearsData[yKey] = {
            students: Array.isArray(state.students) ? state.students : [],
            grades: (state.grades && typeof state.grades === 'object') ? state.grades : {},
            headTeachers: (state.headTeachers && typeof state.headTeachers === 'object') ? state.headTeachers : {}
        };
    } else if (
        (!Array.isArray(state.yearsData[yKey].students) || state.yearsData[yKey].students.length === 0) &&
        Array.isArray(state.students) && state.students.length > 0
    ) {
        state.yearsData[yKey].students = state.students;
        state.yearsData[yKey].grades = state.grades || {};
    }

    loadYearFromBucket(state.schoolYear);
}

async function fetchInitialState() {
    try {
        const res = await fetch('/api/state');
        if (res.ok) {
            const data = await res.json();
            if (data && typeof data === 'object') {
                state = { ...state, ...data };
            }
        }
    } catch (e) {
        console.warn('Cargando estado local por defecto:', e);
    }
    normalizeState();

    // Si el docente solo tiene asignaturas específicas, selecciona la primera automáticamente
    if (Array.isArray(state.assignedSubjects) && !state.assignedSubjects.includes('ALL') && state.assignedSubjects.length > 0) {
        if (!state.assignedSubjects.includes(state.currentSubject)) {
            state.currentSubject = state.assignedSubjects[0];
        }
    }
}

function setSaveStatus(status) {
    const badge = document.getElementById('save-status-badge');
    if (!badge) return;
    if (status === 'saving') {
        badge.innerHTML = `<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Guardando...`;
        badge.className = 'flex items-center gap-1 text-[11px] text-yellow-300';
    } else if (status === 'error') {
        badge.innerHTML = `<i data-lucide="alert-triangle" class="w-3.5 h-3.5"></i> Error al guardar`;
        badge.className = 'flex items-center gap-1 text-[11px] text-red-300';
    } else {
        badge.innerHTML = `<i data-lucide="cloud-check" class="w-3.5 h-3.5"></i> Guardado en servidor`;
        badge.className = 'flex items-center gap-1 text-[11px] text-emerald-300';
    }
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function syncState() {
    saveActiveYearToBucket();
    setSaveStatus('saving');
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
        try {
            const res = await fetch('/api/state', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(state)
            });
            if (res.status === 403) {
                const errData = await res.json().catch(() => ({}));
                showToast(errData.message || 'No tienes permiso para modificar esta asignatura.', 'error');
                setSaveStatus('error');
                await fetchInitialState();
                renderAll();
                return;
            }
            setSaveStatus(res.ok ? 'saved' : 'error');
        } catch (e) {
            setSaveStatus('error');
        }
    }, 350);
}
