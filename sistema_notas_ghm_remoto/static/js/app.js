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

    populateSubjectSelectors();
    await fetchInitialState();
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
    const optionsHtml = SUBJECTS.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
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
    document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.add('hidden');
        pane.style.display = 'none';
    });
    const targetPane = document.getElementById(`tab-content-${tabName}`);
    if (targetPane) {
        targetPane.classList.remove('hidden');
        targetPane.style.display = 'block';
    }

    document.querySelectorAll('#main-nav button').forEach(btn => {
        btn.classList.remove('bg-blue-50', 'text-blue-700');
        btn.classList.add('text-gray-600', 'hover:bg-gray-50');
    });

    const activeBtn = document.getElementById(`tab-btn-${tabName}`);
    if (activeBtn) {
        activeBtn.classList.remove('text-gray-600', 'hover:bg-gray-50');
        activeBtn.classList.add('bg-blue-50', 'text-blue-700');
    }

    if (tabName === 'calificaciones' && typeof renderGradeMatrix === 'function') renderGradeMatrix();
    if (tabName === 'asistencia' && typeof renderAttendanceTable === 'function') renderAttendanceTable();
    if (tabName === 'informes') {
        if (typeof populateReportStudentSelector === 'function') populateReportStudentSelector();
        if (typeof generateReport === 'function') generateReport();
    }

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function selectGrade(gradeCode) {
    state.currentGrade = gradeCode || '1B';
    syncState();
    renderAll();
}

function changeGlobalSubject(subjectId) {
    state.currentSubject = subjectId || 'lenguaje';
    ['global-subject-selector', 'subject-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = state.currentSubject;
    });
    syncState();
    renderGradeMatrix();
}

function updateCourseHeadTeacher(teacherName) {
    if (!state.headTeachers) state.headTeachers = {};
    state.headTeachers[state.currentGrade] = teacherName.trim();
    syncState();
    generateReport();
    showToast('Profesor(a) Jefe actualizado.', 'success');
}

function evaluateStudentPromotionStatus(student, prevBucket) {
    // Evaluamos temporalmente usando los datos del año anterior
    const originalStudents = state.students;
    const originalGrades = state.grades;
    const originalYear = state.schoolYear;

    state.students = prevBucket.students || [];
    state.grades = prevBucket.grades || {};

    let isRepeating = false;
    try {
        const genAvg = typeof computeGeneralAverageForPeriod === 'function'
            ? computeGeneralAverageForPeriod(student.id, 'ANUAL')
            : null;
        const attStats = typeof getStudentAnnualAttendanceStats === 'function'
            ? getStudentAnnualAttendanceStats(student)
            : { pct: 100, totalDays: 0 };

        // Solo reprueba si tiene notas finales registradas bajo 4.0 o asistencia registrada bajo 85%
        const failedGrades = genAvg !== null && genAvg < 4.0;
        const failedAttendance = (attStats.totalDays || 0) > 0 && attStats.pct < 85;
        isRepeating = failedGrades || failedAttendance;
    } catch (e) {
        isRepeating = false;
    } finally {
        state.students = originalStudents;
        state.grades = originalGrades;
        state.schoolYear = originalYear;
    }

    return isRepeating;
}

function promoteStudentsFromPreviousYear(prevYear, targetYear) {
    const prevBucket = state.yearsData?.[String(prevYear)];
    if (!prevBucket || !Array.isArray(prevBucket.students) || prevBucket.students.length === 0) {
        return { promoted: 0, repeated: 0, graduated: 0 };
    }

    if (!state.yearsData[String(targetYear)]) {
        state.yearsData[String(targetYear)] = {
            students: [],
            grades: {},
            headTeachers: {}
        };
    }

    const targetBucket = state.yearsData[String(targetYear)];
    const existingKeys = new Set(
        (targetBucket.students || []).map(s =>
            (s.rut && s.rut.trim()) ? `rut:${s.rut.trim().toLowerCase()}` : `name:${s.name.trim().toLowerCase()}`
        )
    );

    let promoted = 0;
    let repeated = 0;
    let graduated = 0;

    prevBucket.students.forEach((st, idx) => {
        const key = (st.rut && st.rut.trim())
            ? `rut:${st.rut.trim().toLowerCase()}`
            : `name:${st.name.trim().toLowerCase()}`;

        // Evita duplicar si el alumno ya fue promovido antes
        if (existingKeys.has(key)) return;

        const isRepeating = evaluateStudentPromotionStatus(st, prevBucket);
        let destGrade = null;

        if (isRepeating) {
            destGrade = st.grade;
            repeated++;
        } else {
            destGrade = NEXT_GRADE_MAP[st.grade];
            if (!destGrade) {
                graduated++;
                return; // 8° Básico aprobado egresa
            }
            promoted++;
        }

        const newId = `stu_${targetYear}_${idx}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        targetBucket.students.push({
            id: newId,
            name: st.name,
            rut: st.rut || '',
            grade: destGrade,
            attendanceCalendar: {},
            attendanceObs: { S1: '', S2: '' }
        });
        targetBucket.grades[newId] = { S1: {}, S2: {} };
        existingKeys.add(key);
    });

    if (!targetBucket.headTeachers || Object.keys(targetBucket.headTeachers).length === 0) {
        targetBucket.headTeachers = { ...(prevBucket.headTeachers || {}) };
    }

    return { promoted, repeated, graduated };
}

function triggerManualPromotion() {
    saveActiveYearToBucket();
    const targetYear = Number(state.schoolYear || 2026);
    const prevYear = targetYear - 1;
    const prevBucket = state.yearsData?.[String(prevYear)];

    if (!prevBucket || !Array.isArray(prevBucket.students) || prevBucket.students.length === 0) {
        showToast(`No hay estudiantes registrados en el año ${prevYear} para promover a ${targetYear}.`, 'error');
        return;
    }

    const ok = confirm(
        `¿Promover alumnos desde ${prevYear} hacia ${targetYear}?\n\n` +
        `• Aprobados suben al curso siguiente (1°→2°, ..., 7°→8°).\n` +
        `• Reprobados (nota < 4.0 o asistencia < 85%) repiten en su mismo curso.\n` +
        `• 8° Básico aprobado egresa.\n` +
        `• Los alumnos ya existentes en ${targetYear} no se duplicarán.`
    );
    if (!ok) return;

    pushHistorySnapshot();
    const res = promoteStudentsFromPreviousYear(prevYear, targetYear);
    loadYearFromBucket(targetYear);
    syncState();
    renderAll();

    const totalMoved = res.promoted + res.repeated;
    if (totalMoved === 0 && res.graduated === 0) {
        showToast(`Todos los alumnos de ${prevYear} ya estaban promovidos en ${targetYear}.`, 'info');
    } else {
        showToast(`Promoción ${prevYear}→${targetYear}: ${res.promoted} promovidos, ${res.repeated} repitentes, ${res.graduated} egresados.`, 'success');
    }
}

function changeSchoolYear(newYear) {
    const parsed = parseInt(newYear, 10);
    if (isNaN(parsed) || parsed < 2000 || parsed > 2099) {
        showToast('Año escolar inválido.', 'error');
        renderAll();
        return;
    }

    if (parsed === Number(state.schoolYear)) return;

    saveActiveYearToBucket();

    const prevYear = parsed - 1;
    const targetBucket = state.yearsData?.[String(parsed)];
    const prevBucket = state.yearsData?.[String(prevYear)];

    const targetHasStudents = targetBucket && Array.isArray(targetBucket.students) && targetBucket.students.length > 0;
    const prevHasStudents = prevBucket && Array.isArray(prevBucket.students) && prevBucket.students.length > 0;

    if (!targetHasStudents && prevHasStudents) {
        const quierePromover = confirm(
            `Estás pasando al Año Escolar ${parsed} (desde ${prevYear}).\n\n` +
            `¿Deseas promover automáticamente a los ${prevBucket.students.length} alumnos de ${prevYear}?\n` +
            `• Aprobados avanzan de curso (1°→2°, 2°→3°, ..., 7°→8°).\n` +
            `• Reprobados (< 4.0 o < 85% asistencia) repiten su curso.\n` +
            `• 8° Básico aprobado egresa y 1° Básico ${parsed} queda libre para matrícula nueva.`
        );
        if (quierePromover) {
            pushHistorySnapshot();
            const res = promoteStudentsFromPreviousYear(prevYear, parsed);
            showToast(`Promoción lista: ${res.promoted} promovidos, ${res.repeated} repitentes, ${res.graduated} egresados.`, 'success');
        }
    }

    state.schoolYear = parsed;
    loadYearFromBucket(parsed);

    if (state.currentAttendanceMonth && state.currentAttendanceMonth.includes('-')) {
        const monthPart = state.currentAttendanceMonth.split('-')[1] || '03';
        state.currentAttendanceMonth = `${parsed}-${monthPart}`;
    } else {
        state.currentAttendanceMonth = `${parsed}-03`;
    }

    syncState();
    renderAll();
    showToast(`Año escolar activo: ${parsed}.`, 'info');
}

function renderAll() {
    const gradeCode = state.currentGrade || '1B';
    const gradeLabel = GRADE_LABELS[gradeCode] || '1° Año Básico';
    const year = state.schoolYear || 2026;

    document.querySelectorAll('.current-grade-text').forEach(el => {
        el.textContent = gradeLabel;
    });

    document.querySelectorAll('.current-school-year-text').forEach(el => {
        el.textContent = year;
    });

    const gradeSel = document.getElementById('global-grade-selector');
    if (gradeSel) gradeSel.value = gradeCode;

    ['global-year-selector', 'report-year-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = year;
    });

    ['global-subject-selector', 'subject-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = state.currentSubject || 'lenguaje';
    });

    const headInput = document.getElementById('global-head-teacher');
    if (headInput) {
        headInput.value = (state.headTeachers && state.headTeachers[gradeCode]) || '';
    }

    renderStudentsList();
    renderGradeMatrix();
    renderAttendanceTable();
    populateReportStudentSelector();
    generateReport();
    updateUndoButton();

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function loadDemoData() {
    const year = state.schoolYear || 2026;
    if (!confirm(`¿Cargar alumnos y notas de ejemplo en el curso actual del año ${year}?`)) return;
    pushHistorySnapshot();

    const gradeCode = state.currentGrade || '1B';
    const demoStudents = [
        { id: `stu_${year}_${Date.now()}_1`, name: 'Alarcón Muñoz, Sofía Valentina', rut: '24.512.340-1', grade: gradeCode, attendanceCalendar: {}, attendanceObs: { S1: '', S2: '' } },
        { id: `stu_${year}_${Date.now()}_2`, name: 'Cárdenas Soto, Benjamín Alonso', rut: '24.689.112-K', grade: gradeCode, attendanceCalendar: {}, attendanceObs: { S1: '', S2: '' } },
        { id: `stu_${year}_${Date.now()}_3`, name: 'Mancilla Vargas, Emilia Ignacia', rut: '24.703.890-5', grade: gradeCode, attendanceCalendar: {}, attendanceObs: { S1: '', S2: '' } },
        { id: `stu_${year}_${Date.now()}_4`, name: 'Oyarzún Pérez, Mateo Sebastián', rut: '24.811.004-3', grade: gradeCode, attendanceCalendar: {}, attendanceObs: { S1: '', S2: '' } }
    ];

    demoStudents.forEach((st) => {
        state.students.push(st);
        state.grades[st.id] = {
            S1: {
                lenguaje: [6.2, 5.8, 6.5, null, null, null, null, null, null, null],
                matematica: [5.5, 6.0, 5.9, null, null, null, null, null, null, null],
                historia: [6.0, 6.3, null, null, null, null, null, null, null, null],
                ciencias: [5.7, 6.1, null, null, null, null, null, null, null, null],
                ingles: [6.4, 6.0, null, null, null, null, null, null, null, null],
                mapuzugun: [6.5, 6.2, null, null, null, null, null, null, null, null],
                artes: [6.8, 7.0, null, null, null, null, null, null, null, null],
                musica: [6.5, 6.7, null, null, null, null, null, null, null, null],
                edfisica: [6.9, 6.8, null, null, null, null, null, null, null, null],
                tecnologia: [6.4, 6.6, null, null, null, null, null, null, null, null],
                religion: ['MB', 'MB', null, null, null, null, null, null, null, null],
                orientacion: ['MB', 'B', null, null, null, null, null, null, null, null]
            },
            S2: {}
        };
    });

    syncState();
    renderAll();
    showToast(`Datos de ejemplo cargados en el año ${year}.`, 'success');
}

function clearSystemData() {
    const year = state.schoolYear || 2026;
    if (!confirm(`⚠️ ¿Estás seguro de borrar TODOS los estudiantes, notas y asistencia del año ${year}?`)) return;
    pushHistorySnapshot();
    state.students = [];
    state.grades = {};
    syncState();
    renderAll();
    showToast(`Datos del año ${year} limpiados.`, 'info');
}
