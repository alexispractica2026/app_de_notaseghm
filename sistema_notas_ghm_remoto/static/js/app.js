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

function switchTab(tabName) {
    ['alumnos', 'calificaciones', 'asistencia', 'informes', 'exportar'].forEach(name => {
        const btn = document.getElementById(`tab-btn-${name}`);
        const content = document.getElementById(`tab-content-${name}`);
        if (!btn || !content) return;

        if (name === tabName) {
            content.classList.remove('hidden');
            btn.className = 'w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold rounded-lg bg-blue-50 text-blue-900 border-l-4 border-blue-900 transition-all';
        } else {
            content.classList.add('hidden');
            btn.className = 'w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-lg transition-all';
        }
    });

    if (tabName === 'calificaciones') renderGradeMatrix();
    if (tabName === 'asistencia' && typeof renderAttendance === 'function') renderAttendance();
    if (tabName === 'informes' && typeof generateReport === 'function') generateReport();
    if (tabName === 'exportar' && typeof updatePromotionPreview === 'function') updatePromotionPreview();
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function changeSchoolYear(newYear) {
    const yearInt = parseInt(newYear, 10);
    if (!yearInt || yearInt === state.schoolYear) return;

    saveActiveYearToBucket();
    state.schoolYear = yearInt;
    loadYearFromBucket(yearInt);

    const currentMonthPart = (state.currentAttendanceMonth || '2026-03').split('-')[1] || '03';
    state.currentAttendanceMonth = `${yearInt}-${currentMonthPart}`;

    syncState();
    renderAll();
    showToast(`Año escolar cambiado a ${yearInt}.`, 'info');
}

function changeGrade(newGrade) {
    state.currentGrade = newGrade;
    syncState();
    renderAll();
}

function changeCourse(newGrade) {
    changeGrade(newGrade);
}

function changeSubject(newSubject) {
    state.currentSubject = newSubject;
    syncState();
    renderAll();
}

function changeHeadTeacher(teacherName) {
    if (!state.headTeachers || typeof state.headTeachers !== 'object') {
        state.headTeachers = {};
    }
    const grade = state.currentGrade || '1B';
    state.headTeachers[grade] = teacherName;
    saveActiveYearToBucket();
    syncState();
    if (typeof generateReport === 'function') generateReport();
    showToast(`Profesor(a) jefe actualizado para ${GRADE_LABELS[grade]}.`, 'success');
}

function syncSelectorsWithState() {
    const grade = state.currentGrade || '1B';
    const subj = state.currentSubject || 'lenguaje';
    const sem = state.currentSemester || 'S1';
    const year = String(state.schoolYear || 2026);
    const gradeLabel = GRADE_LABELS[grade] || '1° Año Básico';

    ['global-year-selector', 'export-year-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = year;
    });

    ['global-grade-selector', 'attendance-grade-selector', 'report-grade-selector', 'export-grade-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = grade;
    });

    ['global-subject-selector', 'subject-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = subj;
    });

    ['global-period-selector', 'semester-selector', 'attendance-semester-selector', 'report-semester-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = sem;
    });

    const headSel = document.getElementById('head-teacher-selector');
    if (headSel) {
        headSel.value = (state.headTeachers && state.headTeachers[grade]) ? state.headTeachers[grade] : '';
    }

    ['current-grade-badge', 'matrix-grade-label', 'attendance-grade-label', 'report-grade-badge'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = gradeLabel;
    });

    const activeYearBadge = document.getElementById('active-year-badge');
    if (activeYearBadge) activeYearBadge.textContent = `Año ${year}`;
}

function renderAll() {
    syncSelectorsWithState();
    if (typeof renderStudentsList === 'function') renderStudentsList();
    if (typeof renderGradeMatrix === 'function') renderGradeMatrix();
    if (typeof renderAttendance === 'function') renderAttendance();
    if (typeof generateReport === 'function') generateReport();
    if (typeof updatePromotionPreview === 'function') updatePromotionPreview();
    if (typeof updateUndoButton === 'function') updateUndoButton();
    if (typeof lucide !== 'undefined') lucide.createIcons();
}
