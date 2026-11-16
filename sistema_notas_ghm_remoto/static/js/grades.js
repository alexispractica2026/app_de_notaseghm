function ensureStudentGrades(studentId) {
    if (!state.grades[studentId]) {
        state.grades[studentId] = {};
    }
    if (!Array.isArray(state.grades[studentId][state.currentSubject])) {
        state.grades[studentId][state.currentSubject] = Array(10).fill(null);
    }
}

function getStudentSubjectAverage(studentId, subjectId) {
    const subj = SUBJECTS.find(s => s.id === subjectId);
    const studentGrades = state.grades[studentId]?.[subjectId] || Array(10).fill(null);
    const validGrades = studentGrades.filter(g => g !== null);

    if (validGrades.length === 0) return null;

    if (subj && subj.type === 'concept') {
        const sum = validGrades.reduce((acc, g) => acc + (CONCEPT_VALUES[g] || 4.0), 0);
        const avg = sum / validGrades.length;
        return getConceptFromValue(avg);
    } else {
        const sum = validGrades.reduce((acc, g) => acc + g, 0);
        return Math.round((sum / validGrades.length) * 10) / 10;
    }
}

function renderGradeMatrix() {
    const subjectSelector = document.getElementById('subject-selector');
    if (!subjectSelector) return;
    state.currentSubject = subjectSelector.value || 'lenguaje';

    const subjObj = SUBJECTS.find(s => s.id === state.currentSubject);
    const isConcept = subjObj && subjObj.type === 'concept';

    const tipEl = document.getElementById('subject-entry-tip');
    if (tipEl) {
        if (isConcept) {
            tipEl.innerHTML = `⚠️ <b>Asignatura Conceptual:</b> Ingrese <b>MB</b>, <b>B</b>, <b>S</b> o <b>I</b>. Para borrar una nota equivocada, deja la celda vacía o presiona <b>Suprimir</b>.`;
        } else {
            tipEl.innerHTML = `📈 <b>Asignatura Numérica:</b> Ingrese notas de <b>1.0 a 7.0</b>. Para corregir o borrar una nota, sobrescríbela o déjala en blanco.`;
        }
    }

    const container = document.getElementById('grade-matrix-body');
    if (!container) return;
    const filtered = getFilteredStudents();

    if (filtered.length === 0) {
        container.innerHTML = `
            <tr>
                <td colspan="13" class="px-4 py-8 text-center text-gray-400">Debes ingresar alumnos en "Ingreso de Alumnos" antes de calificar.</td>
            </tr>
        `;
        return;
    }

    container.innerHTML = filtered.map((student, sIdx) => {
        ensureStudentGrades(student.id);
        const studentGrades = state.grades[student.id][state.currentSubject];

        const gradeInputsHtml = Array(10).fill(0).map((_, gIdx) => {
            const rawValue = studentGrades[gIdx];
            const gradeVal = rawValue !== null ? (isConcept ? rawValue : Number(rawValue).toFixed(1)) : '';

            let textColor = 'text-gray-700';
            if (rawValue !== null) {
                const isDeficient = isConcept ? (rawValue === 'I') : (rawValue < 4.0);
                textColor = isDeficient ? 'text-red-600 font-bold bg-red-50' : 'text-blue-600 font-bold bg-blue-50';
            }

            return `
                <td class="p-1 border border-gray-200 text-center">
                    <input 
                        type="text" 
                        value="${gradeVal}"
                        placeholder="-"
                        onfocus="this.select()"
                        onblur="validateAndSaveGrade(this, '${student.id}', ${gIdx})"
                        onkeydown="handleKeyboardNavigation(event, ${sIdx}, ${gIdx})"
                        id="g-${sIdx}-${gIdx}"
                        class="w-10 h-8 text-center border border-gray-200 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none transition font-semibold ${textColor} uppercase"
                    >
                </td>
            `;
        }).join('');

        const avgVal = getStudentSubjectAverage(student.id, state.currentSubject);
        let averageStr = '-';
        let avgColor = 'text-gray-400';

        if (avgVal !== null) {
            averageStr = isConcept ? avgVal : Number(avgVal).toFixed(1);
            const isDeficient = isConcept ? (avgVal === 'I') : (avgVal < 4.0);
            avgColor = isDeficient ? 'text-red-600 font-black' : 'text-blue-700 font-black';
        }

        return `
            <tr class="hover:bg-slate-50 transition">
                <td class="px-3 py-2 text-center border border-gray-200 text-xs font-bold text-gray-400">${sIdx + 1}</td>
                <td class="px-4 py-2 border border-gray-200 text-xs font-bold text-gray-800 truncate max-w-[180px]" title="${escapeHtml(student.name)}">
                    ${escapeHtml(student.name)}
                </td>
                ${gradeInputsHtml}
                <td class="px-3 py-2 border border-gray-200 bg-blue-50 text-center font-bold text-sm ${avgColor}" id="avg-${student.id}">
                    ${averageStr}
                </td>
            </tr>
        `;
    }).join('');
}

function handleKeyboardNavigation(e, r, c) {
    let nextEl = null;
    if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        nextEl = document.getElementById(`g-${r}-${c + 1}`) || document.getElementById(`g-${r + 1}-0`);
    } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        nextEl = document.getElementById(`g-${r}-${c - 1}`) || document.getElementById(`g-${r - 1}-9`);
    } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        nextEl = document.getElementById(`g-${r + 1}-${c}`);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        nextEl = document.getElementById(`g-${r - 1}-${c}`);
    }

    if (nextEl) {
        nextEl.focus();
        nextEl.select();
    }
}

function validateAndSaveGrade(input, studentId, gradeIdx) {
    ensureStudentGrades(studentId);
    const subjObj = SUBJECTS.find(s => s.id === state.currentSubject);
    const isConcept = subjObj && subjObj.type === 'concept';
    let rawValue = input.value.trim().toUpperCase();
    const prevVal = state.grades[studentId][state.currentSubject][gradeIdx];

    if (rawValue === '' || rawValue === '-') {
        if (prevVal === null) {
            input.value = '';
            return;
        }
        pushHistorySnapshot();
        state.grades[studentId][state.currentSubject][gradeIdx] = null;
        input.value = '';
        input.className = "w-10 h-8 text-center border border-gray-200 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none transition font-semibold text-gray-700 uppercase";
        syncState();
        updateLiveAverage(studentId);
        return;
    }

    if (isConcept) {
        if (!['MB', 'B', 'S', 'I'].includes(rawValue)) {
            showToast('Concepto no válido. Use MB, B, S o I.', 'error');
            input.value = prevVal !== null ? prevVal : '';
            return;
        }
        if (prevVal === rawValue) {
            input.value = rawValue;
            return;
        }
        pushHistorySnapshot();
        state.grades[studentId][state.currentSubject][gradeIdx] = rawValue;
        input.value = rawValue;
        input.className = rawValue === 'I'
            ? "w-10 h-8 text-center border border-gray-200 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none transition font-black text-red-600 bg-red-50 uppercase"
            : "w-10 h-8 text-center border border-gray-200 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none transition font-black text-blue-600 bg-blue-50 uppercase";
    } else {
        let num = parseFloat(rawValue.replace(',', '.'));
        if (!isNaN(num) && num > 10 && num <= 70) num = num / 10;

        if (isNaN(num) || num < 1.0 || num > 7.0) {
            showToast('Nota fuera de rango (1.0 a 7.0)', 'error');
            input.value = prevVal !== null ? prevVal.toFixed(1) : '';
            return;
        }

        const finalGrade = Math.round(num * 10) / 10;
        if (prevVal === finalGrade) {
            input.value = finalGrade.toFixed(1);
            return;
        }
        pushHistorySnapshot();
        state.grades[studentId][state.currentSubject][gradeIdx] = finalGrade;
        input.value = finalGrade.toFixed(1);
        input.className = finalGrade < 4.0
            ? "w-10 h-8 text-center border border-gray-200 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none transition font-black text-red-600 bg-red-50 uppercase"
            : "w-10 h-8 text-center border border-gray-200 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none transition font-black text-blue-600 bg-blue-50 uppercase";
    }

    syncState();
    updateLiveAverage(studentId);
}

function clearSubjectColumn(colIdx) {
    const filtered = getFilteredStudents();
    if (filtered.length === 0) return;
    const subjObj = SUBJECTS.find(s => s.id === state.currentSubject);
    if (!confirm(`¿Borrar todas las notas de la columna N${colIdx + 1} en ${subjObj.name} para este curso?`)) return;

    pushHistorySnapshot();
    filtered.forEach(student => {
        if (state.grades[student.id] && state.grades[student.id][state.currentSubject]) {
            state.grades[student.id][state.currentSubject][colIdx] = null;
        }
    });
    syncState();
    renderGradeMatrix();
    showToast(`Columna N${colIdx + 1} limpiada correctamente.`, 'info');
}

function updateLiveAverage(studentId) {
    const subjObj = SUBJECTS.find(s => s.id === state.currentSubject);
    const isConcept = subjObj && subjObj.type === 'concept';
    const avgVal = getStudentSubjectAverage(studentId, state.currentSubject);
    const avgCell = document.getElementById(`avg-${studentId}`);
    if (!avgCell) return;

    if (avgVal === null) {
        avgCell.innerText = '-';
        avgCell.className = "px-3 py-2 border border-gray-200 bg-blue-50 text-center font-bold text-sm text-gray-400";
    } else {
        avgCell.innerText = isConcept ? avgVal : Number(avgVal).toFixed(1);
        const isDeficient = isConcept ? (avgVal === 'I') : (avgVal < 4.0);
        avgCell.className = isDeficient
            ? "px-3 py-2 border border-gray-200 bg-blue-50 text-center font-black text-sm text-red-600"
            : "px-3 py-2 border border-gray-200 bg-blue-50 text-center font-black text-sm text-blue-700";
    }
}
