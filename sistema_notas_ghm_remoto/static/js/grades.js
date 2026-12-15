function changeSemester(newSem) {
    state.currentSemester = newSem || 'S1';
    const year = state.schoolYear || 2026;
    if (newSem === 'S2' && state.currentAttendanceMonth && state.currentAttendanceMonth < `${year}-08`) {
        state.currentAttendanceMonth = `${year}-08`;
    } else if (newSem === 'S1' && state.currentAttendanceMonth && state.currentAttendanceMonth >= `${year}-08`) {
        state.currentAttendanceMonth = `${year}-03`;
    }
    syncState();
    renderAll();
}

function getStudentSubjectAverage(studentId, subjectId, semesterOverride = null) {
    const sem = semesterOverride || ((state.currentSemester === 'S2') ? 'S2' : 'S1');
    const subGrades = state.grades[studentId]?.[sem]?.[subjectId] || [];
    const subj = SUBJECTS.find(s => s.id === subjectId);
    const valid = subGrades.filter(g => (g !== null && g !== '' && !isNaN(Number(g))) || (subj?.type === 'concept' && g !== null && g !== ''));

    if (valid.length === 0) return null;

    if (subj && subj.type === 'concept') {
        const sumConcepts = valid.reduce((acc, c) => acc + (CONCEPT_VALUES[c] || 4.0), 0);
        return getConceptFromValue(sumConcepts / valid.length);
    }

    const sum = valid.reduce((acc, val) => acc + Number(val), 0);
    return Math.round((sum / valid.length) * 10) / 10;
}

function renderGradeMatrix(focusCoords = null) {
    const tbody = document.getElementById('grade-matrix-body');
    if (!tbody) return;
    const filtered = getFilteredStudents();
    const subjId = state.currentSubject || 'lenguaje';
    const sem = (state.currentSemester === 'S2') ? 'S2' : 'S1';
    const currentSubj = SUBJECTS.find(s => s.id === subjId);
    const isConcept = currentSubj && currentSubj.type === 'concept';
    const editable = canEditSubject(subjId);

    ['global-period-selector', 'semester-selector', 'attendance-semester-selector', 'report-semester-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = state.currentSemester || 'S1';
    });

    const tipEl = document.getElementById('subject-entry-tip');
    if (tipEl) {
        if (!editable) {
            const allowedNames = (state.assignedSubjects || [])
                .map(id => getSubjectNameById(id))
                .join(', ');
            tipEl.innerHTML = `<span class="text-red-700 font-extrabold">🔒 MODO SOLO LECTURA: No tienes permiso para editar ${currentSubj?.name || subjId}. Tus asignaturas asignadas son: ${escapeHtml(allowedNames || 'Ninguna')}.</span>`;
        } else {
            tipEl.innerHTML = isConcept
                ? `ℹ️ Modo Conceptos (${currentSubj.name}): Escribe MB, B, S o I y muévete libremente con las flechas (↑ ↓ ← →) o Enter.`
                : `ℹ️ Modo Numérico (${currentSubj.name}): Escribe notas (ej: 6, 65 o 6.5) y pasa directo a la otra casilla con las flechas (↑ ↓ ← →) o Enter.`;
        }
    }

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="13" class="p-8 text-center text-gray-400">No hay estudiantes en este curso. Registra alumnos primero en "Ingreso de Alumnos".</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map((student, index) => {
        if (!state.grades[student.id]) state.grades[student.id] = { S1: {}, S2: {} };
        if (!state.grades[student.id][sem]) state.grades[student.id][sem] = {};
        if (!state.grades[student.id][sem][subjId]) {
            state.grades[student.id][sem][subjId] = Array(10).fill(null);
        }

        const subGrades = state.grades[student.id][sem][subjId];
        const avgVal = getStudentSubjectAverage(student.id, subjId, sem);
        let avgDisplay = '-';
        let avgClass = 'text-gray-400';

        if (avgVal !== null) {
            avgDisplay = isConcept ? avgVal : Number(avgVal).toFixed(1);
            const deficient = isConcept ? (avgVal === 'I') : (Number(avgVal) < 4.0);
            avgClass = deficient ? 'text-red-600' : 'text-blue-900';
        }

        const cellsHtml = Array(10).fill(0).map((_, colIdx) => {
            const val = subGrades[colIdx];
            const displayVal = val !== null ? (isConcept ? val : Number(val).toFixed(1)) : '';
            const deficient = val !== null && (isConcept ? (val === 'I') : (Number(val) < 4.0));
            const colorClass = deficient ? 'text-red-600 font-bold bg-red-50/40' : 'text-blue-800 font-semibold';

            if (!editable) {
                return `
                    <td class="p-0 border border-gray-200 bg-slate-100/80">
                        <input type="text"
                               value="${displayVal}"
                               disabled
                               title="Solo lectura: asignatura no asignada a tu usuario"
                               class="w-full h-9 text-center text-xs bg-slate-100/80 cursor-not-allowed select-none uppercase ${colorClass}"
                               placeholder="-">
                    </td>
                `;
            }

            return `
                <td class="p-0 border border-gray-200">
                    <input type="text"
                           value="${displayVal}"
                           data-student-id="${student.id}"
                           data-row="${index}"
                           data-col="${colIdx}"
                           onfocus="this.select()"
                           onkeydown="handleMatrixKeydown(event, '${student.id}', ${index}, ${colIdx})"
                           onchange="validateAndSaveGrade('${student.id}', ${colIdx}, this)"
                           class="w-full h-9 text-center text-xs focus:outline-none focus:bg-yellow-100 focus:ring-2 focus:ring-blue-600 uppercase ${colorClass}"
                           placeholder="-">
                </td>
            `;
        }).join('');

        return `
            <tr class="hover:bg-blue-50/30 transition">
                <td class="px-2 py-2 text-center font-bold text-gray-400 border border-gray-200 text-xs">${index + 1}</td>
                <td class="px-3 py-2 font-semibold text-gray-900 border border-gray-200 text-xs whitespace-nowrap">${escapeHtml(student.name)}</td>
                ${cellsHtml}
                <td class="px-2 py-2 text-center font-black text-xs bg-blue-50/70 border border-gray-200 ${avgClass}">${avgDisplay}</td>
            </tr>
        `;
    }).join('');

    if (editable && focusCoords && typeof focusCoords.row === 'number' && typeof focusCoords.col === 'number') {
        const nextInput = document.querySelector(`input[data-row="${focusCoords.row}"][data-col="${focusCoords.col}"]`);
        if (nextInput) {
            nextInput.focus();
            nextInput.select();
        }
    }
}

function validateAndSaveGrade(studentId, colIdx, inputEl, nextFocus = null) {
    const subjId = state.currentSubject || 'lenguaje';
    if (!canEditSubject(subjId)) {
        showToast('No tienes permiso para editar notas en esta asignatura.', 'error');
        renderGradeMatrix();
        return;
    }

    const sem = (state.currentSemester === 'S2') ? 'S2' : 'S1';
    const currentSubj = SUBJECTS.find(s => s.id === subjId);
    const isConcept = currentSubj && currentSubj.type === 'concept';
    const raw = inputEl.value.trim().toUpperCase().replace(',', '.');

    if (!state.grades[studentId]) state.grades[studentId] = { S1: {}, S2: {} };
    if (!state.grades[studentId][sem]) state.grades[studentId][sem] = {};
    if (!state.grades[studentId][sem][subjId]) state.grades[studentId][sem][subjId] = Array(10).fill(null);

    const prevVal = state.grades[studentId][sem][subjId][colIdx];

    if (raw === '' || raw === '-') {
        if (prevVal !== null) {
            pushHistorySnapshot();
            state.grades[studentId][sem][subjId][colIdx] = null;
            syncState();
            renderGradeMatrix(nextFocus);
            generateReport();
        } else if (nextFocus) {
            const target = document.querySelector(`input[data-row="${nextFocus.row}"][data-col="${nextFocus.col}"]`);
            if (target) { target.focus(); target.select(); }
        }
        return;
    }

    if (isConcept) {
        if (!['MB', 'B', 'S', 'I'].includes(raw)) {
            showToast('Concepto inválido. Usa MB, B, S o I.', 'error');
            renderGradeMatrix({ row: Number(inputEl.dataset.row), col: colIdx });
            return;
        }
        if (prevVal !== raw) {
            pushHistorySnapshot();
            state.grades[studentId][sem][subjId][colIdx] = raw;
            syncState();
            renderGradeMatrix(nextFocus);
            generateReport();
        } else if (nextFocus) {
            const target = document.querySelector(`input[data-row="${nextFocus.row}"][data-col="${nextFocus.col}"]`);
            if (target) { target.focus(); target.select(); }
        }
        return;
    }

    let num = parseFloat(raw);
    if (!isNaN(num) && num >= 10 && num <= 70 && !raw.includes('.')) {
        num = num / 10;
    }

    if (isNaN(num) || num < 1.0 || num > 7.0) {
        showToast('Nota inválida. Debe estar entre 1.0 y 7.0.', 'error');
        renderGradeMatrix({ row: Number(inputEl.dataset.row), col: colIdx });
        return;
    }

    const rounded = Math.round(num * 10) / 10;
    if (prevVal !== rounded) {
        pushHistorySnapshot();
        state.grades[studentId][sem][subjId][colIdx] = rounded;
        syncState();
        renderGradeMatrix(nextFocus);
        generateReport();
    } else if (nextFocus) {
        const target = document.querySelector(`input[data-row="${nextFocus.row}"][data-col="${nextFocus.col}"]`);
        if (target) { target.focus(); target.select(); }
    }
}

function clearSubjectColumn(colIdx) {
    const subjId = state.currentSubject || 'lenguaje';
    if (!canEditSubject(subjId)) {
        showToast('No tienes permiso para limpiar notas en esta asignatura.', 'error');
        return;
    }

    const filtered = getFilteredStudents();
    if (filtered.length === 0) return;

    const sem = (state.currentSemester === 'S2') ? 'S2' : 'S1';

    if (!confirm(`¿Limpiar todas las notas de la columna N${colIdx + 1} en este curso?`)) return;

    pushHistorySnapshot();
    filtered.forEach(s => {
        if (state.grades[s.id]?.[sem]?.[subjId]) {
            state.grades[s.id][sem][subjId][colIdx] = null;
        }
    });

    syncState();
    renderGradeMatrix();
    generateReport();
    showToast(`Columna N${colIdx + 1} limpiada.`, 'info');
}

function handleMatrixKeydown(e, studentId, row, col) {
    let nextRow = row;
    let nextCol = col;

    if (e.key === 'ArrowDown' || e.key === 'Enter') {
        e.preventDefault();
        nextRow = row + 1;
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        nextRow = row - 1;
    } else if (e.key === 'ArrowRight' || e.key === 'Tab') {
        if (e.key === 'Tab' && e.shiftKey) {
            e.preventDefault();
            nextCol = col - 1;
        } else {
            e.preventDefault();
            nextCol = col + 1;
        }
    } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        nextCol = col - 1;
    } else {
        return;
    }

    validateAndSaveGrade(studentId, col, e.target, { row: nextRow, col: nextCol });
}
